//! TurboWeb: her sekme ayrı bir WebView'dir (tab-1, tab-2, ...), araç çubuğu en üstte durur.

mod toolbar;

use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use serde::Serialize;
use tauri::{
    webview::{DownloadEvent, NewWindowResponse},
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewBuilder,
    WebviewUrl, Window, WindowBuilder, WindowEvent,
};

const OPTIMIZER_JS: &str = include_str!("../../src/optimizer.js");
const WINDOW_LABEL: &str = "main";
const TOOLBAR_LABEL: &str = "toolbar";
/// 34 px sekme şeridi + 40 px adres çubuğu.
pub(crate) const TOOLBAR_HEIGHT: f64 = 74.0;
const HOME_URL: &str = "https://www.google.com/";
const AI_MODE_URL: &str = "https://www.google.com/search?udm=50";

#[derive(Clone, Serialize)]
struct Tab {
    id: String,
    url: String,
    title: String,
}

#[derive(Clone, Serialize)]
struct Snapshot {
    tabs: Vec<Tab>,
    active: String,
}

pub(crate) struct BrowserState {
    tabs: Vec<Tab>,
    active: String,
    next_id: u32,
    pub(crate) toolbar_height: f64,
}

pub(crate) struct Browser {
    state: Mutex<BrowserState>,
    /// Sekme aç/kapat/değiştir işlemlerini sıraya sokar. Ana iş parçacığı bu kilidi hiç almaz.
    ops: Mutex<()>,
}

impl Browser {
    fn new() -> Self {
        Self {
            state: Mutex::new(BrowserState {
                tabs: Vec::new(),
                active: String::new(),
                next_id: 1,
                toolbar_height: TOOLBAR_HEIGHT,
            }),
            ops: Mutex::new(()),
        }
    }

    // Bu kilit hiçbir WebView çağrısı sırasında elde tutulmaz (kilitlenme olmaz).
    pub(crate) fn lock(&self) -> MutexGuard<'_, BrowserState> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }
}

fn snapshot(app: &AppHandle) -> Snapshot {
    let browser = app.state::<Browser>();
    let state = browser.lock();
    Snapshot {
        tabs: state.tabs.clone(),
        active: state.active.clone(),
    }
}

fn emit_tabs(app: &AppHandle) {
    let _ = app.emit_to(TOOLBAR_LABEL, "tabs-changed", snapshot(app));
}

/// Sekmenin adresini/başlığını günceller; yalnızca gerçekten değiştiyse arayüze bildirir.
fn update_tab(app: &AppHandle, id: &str, url: Option<&Url>, title: Option<String>) {
    let changed = {
        let browser = app.state::<Browser>();
        let mut state = browser.lock();
        let Some(tab) = state.tabs.iter_mut().find(|t| t.id == id) else {
            return;
        };
        let mut changed = false;
        if let Some(url) = url.filter(|u| matches!(u.scheme(), "http" | "https")) {
            if tab.url != url.as_str() {
                tab.url = url.to_string();
                changed = true;
            }
        }
        if let Some(title) = title {
            if tab.title != title {
                tab.title = title;
                changed = true;
            }
        }
        changed
    };
    if changed {
        emit_tabs(app);
    }
}

fn window_size(window: &Window) -> Option<(f64, f64)> {
    let scale = window.scale_factor().ok()?;
    let size = window.inner_size().ok()?.to_logical::<f64>(scale);
    // Simge durumuna küçültülmüşken boyut 0 gelir.
    (size.width > 0.0 && size.height > 0.0).then_some((size.width, size.height))
}

fn layout(app: &AppHandle) {
    let Some(window) = app.get_window(WINDOW_LABEL) else {
        return;
    };
    let Some((width, height)) = window_size(&window) else {
        return;
    };
    let (toolbar_height, ids) = {
        let browser = app.state::<Browser>();
        let state = browser.lock();
        let ids: Vec<String> = state.tabs.iter().map(|t| t.id.clone()).collect();
        (state.toolbar_height, ids)
    };
    if let Some(toolbar) = app.get_webview(TOOLBAR_LABEL) {
        let _ = toolbar.set_size(LogicalSize::new(width, toolbar_height));
    }
    for id in ids {
        if let Some(webview) = app.get_webview(&id) {
            let _ = webview.set_position(LogicalPosition::new(0.0, TOOLBAR_HEIGHT));
            let _ = webview.set_size(LogicalSize::new(width, (height - TOOLBAR_HEIGHT).max(1.0)));
        }
    }
}

fn open_tab(app: &AppHandle, url: Url) -> tauri::Result<String> {
    let browser = app.state::<Browser>();
    let _ops = browser.ops.lock().unwrap_or_else(|e| e.into_inner());
    open_tab_locked(app, url)
}

fn open_tab_locked(app: &AppHandle, url: Url) -> tauri::Result<String> {
    let window = app
        .get_window(WINDOW_LABEL)
        .ok_or(tauri::Error::WindowNotFound)?;
    let (width, height) = window_size(&window).unwrap_or((1280.0, 800.0));

    let id = {
        let browser = app.state::<Browser>();
        let mut state = browser.lock();
        let id = format!("tab-{}", state.next_id);
        state.next_id += 1;
        // Geri çağrılar sekmeyi bulabilsin diye WebView oluşmadan önce listeye eklenir.
        state.tabs.push(Tab {
            id: id.clone(),
            url: url.to_string(),
            title: String::new(),
        });
        id
    };

    let nav_app = app.clone();
    let nav_id = id.clone();
    let title_app = app.clone();
    let popup_app = app.clone();

    let builder = WebviewBuilder::new(&id, WebviewUrl::External(url))
        .initialization_script(OPTIMIZER_JS)
        .on_navigation(move |url| {
            update_tab(&nav_app, &nav_id, Some(url), None);
            true
        })
        .on_document_title_changed(move |webview, title| {
            update_tab(&title_app, webview.label(), None, Some(title));
        })
        .on_new_window(move |url, _features| {
            // target="_blank" ve window.open yeni sekmede açılır. WebView2 geri çağrısının
            // içinde WebView oluşturmak kilitlendiği için iş başka göreve devredilir.
            if matches!(url.scheme(), "http" | "https") {
                let app = popup_app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(err) = open_tab(&app, url) {
                        eprintln!("[new-window] {err}");
                    }
                });
            }
            NewWindowResponse::Deny
        })
        .on_download(|_webview, event| {
            // Varsayılan hedef (İndirilenler klasörü) kullanılır.
            if let DownloadEvent::Finished { url, success: false, .. } = event {
                eprintln!("[download] indirilemedi: {url}");
            }
            true
        });

    let created = window.add_child(
        builder,
        LogicalPosition::new(0.0, TOOLBAR_HEIGHT),
        LogicalSize::new(width, (height - TOOLBAR_HEIGHT).max(1.0)),
    );
    if let Err(err) = created {
        app.state::<Browser>().lock().tabs.retain(|t| t.id != id);
        return Err(err);
    }

    activate_locked(app, &id)?;
    Ok(id)
}

fn activate_locked(app: &AppHandle, id: &str) -> tauri::Result<()> {
    let others: Vec<String> = {
        let browser = app.state::<Browser>();
        let mut state = browser.lock();
        if !state.tabs.iter().any(|t| t.id == id) {
            return Ok(());
        }
        state.active = id.to_string();
        state
            .tabs
            .iter()
            .filter(|t| t.id != id)
            .map(|t| t.id.clone())
            .collect()
    };
    // Önce yenisini göster, sonra diğerlerini gizle (arada boş ekran görünmez).
    if let Some(webview) = app.get_webview(id) {
        webview.show()?;
        webview.set_focus()?;
    }
    for other in others {
        if let Some(webview) = app.get_webview(&other) {
            webview.hide()?;
        }
    }
    emit_tabs(app);
    Ok(())
}

fn close_tab(app: &AppHandle, id: &str) -> tauri::Result<()> {
    let browser = app.state::<Browser>();
    let _ops = browser.ops.lock().unwrap_or_else(|e| e.into_inner());

    let (was_active, neighbor) = {
        let mut state = browser.lock();
        let Some(index) = state.tabs.iter().position(|t| t.id == id) else {
            return Ok(());
        };
        state.tabs.remove(index);
        // Chrome gibi: sağdaki sekme, yoksa soldaki.
        let neighbor = state
            .tabs
            .get(index)
            .or_else(|| state.tabs.last())
            .map(|t| t.id.clone());
        (state.active == id, neighbor)
    };

    match neighbor {
        // Son sekme kapatıldıysa yerine Google açılır.
        None => {
            open_tab_locked(app, parse_input(HOME_URL)?)?;
        }
        Some(next) if was_active => activate_locked(app, &next)?,
        Some(_) => emit_tabs(app),
    }
    if let Some(webview) = app.get_webview(id) {
        webview.close()?;
    }
    Ok(())
}

/// Adres çubuğu girdisini URL'ye ya da Google aramasına dönüştürür.
fn parse_input(input: &str) -> tauri::Result<Url> {
    let value = input.trim();
    let has_space = value.chars().any(char::is_whitespace);
    let lower = value.to_ascii_lowercase();
    let direct = if lower.starts_with("http://") || lower.starts_with("https://") {
        Url::parse(value).ok()
    } else if !has_space && (lower.starts_with("localhost") || lower.starts_with("127.0.0.1")) {
        Url::parse(&format!("http://{value}")).ok()
    } else if !has_space && value.contains('.') {
        Url::parse(&format!("https://{value}")).ok()
    } else {
        None
    };
    if let Some(url) = direct {
        return Ok(url);
    }
    let mut search = Url::parse("https://www.google.com/search").expect("sabit URL");
    search.query_pairs_mut().append_pair("q", value);
    Ok(search)
}

fn active_webview(app: &AppHandle) -> Result<Webview, String> {
    let id = app.state::<Browser>().lock().active.clone();
    app.get_webview(&id)
        .ok_or_else(|| "aktif sekme yok".to_string())
}

// Sekme komutları `async`: WebView2'de senkron komut içinde WebView oluşturmak kilitlenir.
#[tauri::command]
async fn tab_create(app: AppHandle, url: Option<String>) -> Result<String, String> {
    let target = parse_input(url.as_deref().unwrap_or(HOME_URL)).map_err(|e| e.to_string())?;
    open_tab(&app, target).map_err(|e| e.to_string())
}

#[tauri::command]
async fn tab_switch(app: AppHandle, id: String) -> Result<(), String> {
    let browser = app.state::<Browser>();
    let _ops = browser.ops.lock().unwrap_or_else(|e| e.into_inner());
    activate_locked(&app, &id).map_err(|e| e.to_string())
}

#[tauri::command]
async fn tab_close(app: AppHandle, id: String) -> Result<(), String> {
    close_tab(&app, &id).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_tabs(app: AppHandle) -> Snapshot {
    snapshot(&app)
}

#[tauri::command]
fn nav_go(app: AppHandle, url: String) -> Result<(), String> {
    let target = parse_input(&url).map_err(|e| e.to_string())?;
    let webview = active_webview(&app)?;
    webview.navigate(target).map_err(|e| e.to_string())?;
    webview.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
fn nav_back(app: AppHandle) -> Result<(), String> {
    active_webview(&app)?
        .eval("history.back()")
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn nav_forward(app: AppHandle) -> Result<(), String> {
    active_webview(&app)?
        .eval("history.forward()")
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn nav_reload(app: AppHandle) -> Result<(), String> {
    active_webview(&app)?.reload().map_err(|e| e.to_string())
}

#[tauri::command]
fn nav_ai_mode(app: AppHandle) -> Result<(), String> {
    nav_go(app, AI_MODE_URL.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Browser::new())
        .invoke_handler(tauri::generate_handler![
            tab_create,
            tab_switch,
            tab_close,
            get_tabs,
            nav_go,
            nav_back,
            nav_forward,
            nav_reload,
            nav_ai_mode,
            toolbar::set_toolbar_height
        ])
        .setup(|app| {
            let window = WindowBuilder::new(app, WINDOW_LABEL)
                .title("TurboWeb")
                .inner_size(1280.0, 800.0)
                .min_inner_size(480.0, 320.0)
                .theme(Some(tauri::Theme::Dark))
                .build()?;

            let width = window_size(&window).map_or(1280.0, |s| s.0);
            window.add_child(
                WebviewBuilder::new(TOOLBAR_LABEL, WebviewUrl::App("index.html".into())),
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(width, TOOLBAR_HEIGHT),
            )?;

            let handle = app.handle().clone();
            window.on_window_event(move |event| {
                if matches!(
                    event,
                    WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. }
                ) {
                    layout(&handle);
                }
            });

            open_tab(app.handle(), parse_input(HOME_URL)?)?;

            // Google AI Modu gibi sayfalar adresi pushState ile değiştirir; bu gezinme
            // olayı üretmez, o yüzden aktif sekmenin adresi düzenli okunur.
            let handle = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_millis(500));
                let id = handle.state::<Browser>().lock().active.clone();
                if let Some(webview) = handle.get_webview(&id) {
                    if let Ok(url) = webview.url() {
                        update_tab(&handle, &id, Some(&url), None);
                    }
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("TurboWeb başlatılamadı");
}
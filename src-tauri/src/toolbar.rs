//! Araç çubuğu webview'ini büyütür/küçültür ve içerik webview'inin üstünde tutar.
//! İçerik webview'ine hiç dokunulmaz; liste sayfanın üzerine biner.

use tauri::{LogicalSize, State, Webview};

use crate::{Browser, TOOLBAR_HEIGHT};

// `webview` parametresi komutu çağıran webview'dir, yani araç çubuğunun kendisi.
#[tauri::command]
pub(crate) fn set_toolbar_height(
    webview: Webview,
    browser: State<'_, Browser>,
    height: f64,
) -> Result<(), String> {
    let height = height.clamp(TOOLBAR_HEIGHT, 600.0);
    // Pencere yeniden boyutlanınca açık liste kapanmasın diye yükseklik saklanır.
    browser.lock().toolbar_height = height;

    let window = webview.window();
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let width = window
        .inner_size()
        .map_err(|e| e.to_string())?
        .to_logical::<f64>(scale)
        .width;

    webview
        .set_size(LogicalSize::new(width, height))
        .map_err(|e| e.to_string())?;

    #[cfg(windows)]
    bring_to_front(&webview)?;

    Ok(())
}

/// Sonradan eklenen içerik webview'i üstte kalır; araç çubuğunu z-sırasında en öne al.
#[cfg(windows)]
fn bring_to_front(webview: &Webview) -> Result<(), String> {
    use std::ffi::c_void;

    #[link(name = "user32")]
    unsafe extern "system" {
        fn SetWindowPos(
            hwnd: *mut c_void,
            insert_after: *mut c_void, // null = HWND_TOP
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            flags: u32,
        ) -> i32;
    }
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOACTIVATE: u32 = 0x0010;

    webview
        .with_webview(|platform| unsafe {
            // WebView2'yi barındıran kapsayıcı pencerenin HWND'i.
            let mut hwnd = Default::default();
            if platform.controller().ParentWindow(&mut hwnd).is_ok() {
                SetWindowPos(
                    hwnd.0 as *mut c_void,
                    std::ptr::null_mut(),
                    0,
                    0,
                    0,
                    0,
                    SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE,
                );
            }
        })
        .map_err(|e| e.to_string())
}
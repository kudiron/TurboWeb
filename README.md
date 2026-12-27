<p align="center">
  <img src="banner.png" alt="TurboWeb Banner" width="100%">
</p>


# ⚡ TurboWeb

**[🇬🇧 English](#-english)** | **[🇹🇷 Türkçe](#-türkçe)**

---

## 🇬🇧 English

**TurboWeb** is an ultra-lightweight, high-performance desktop browser built with **Tauri v2 (Rust + WebView2)**. It is specifically engineered to eliminate severe browser lag, high RAM consumption, and freezing caused by massive DOM bloat in long AI chat threads (such as Google Search AI Mode, ChatGPT, Claude) and infinite-scroll web applications.

### 🚀 Key Features

* **Real-Time DOM Pruning & Virtualization (`optimizer.js`):** Automatically monitors page mutations and strips bloated older HTML structures from the DOM while preserving recent active messages—reducing **130,000+ DOM nodes down to < 5,000 nodes** and cutting load times by up to **7.5x**.
* **Code Block Flattening:** Converts heavy syntax-highlighted `<pre>` and `<code>` trees (which generate tens of thousands of nested `<span>` tags) into lightweight plain text.
* **SPA-Aware Live Load Timer:** Tracks Single Page Application (`pushState` / `popstate`) navigation and measures exact time-to-interactive once network and DOM mutations settle.
* **Floating Control HUD:** Draggable dark-mode overlay featuring live DOM node counters, archived block stats, manual aggressive purge, one-click `.txt` chat history export, and a Turbo Mode toggle.
* **Multi-Tab Chrome-Style UI:** Native multi-webview tab strip, dynamic overlay address bar with local search/URL autocomplete history, and smart protection for login pages (`https://google.com`) and standard search results.
* **Tiny Footprint:** Uses the OS-native WebView2 engine instead of bundling a separate Chromium instance, keeping binary size under **10 MB** and idle RAM usage minimal.

### 📊 Real-World Benchmark (100+ Message AI Thread)

| Metric | Standard Browser | TurboWeb (Optimized) |
| :--- | :--- | :--- |
| **Active DOM Nodes** | `131,785 nodes` | `~4,900 nodes` |
| **Full Load / Interactive Time** | `03m 47.3s` | `00m 30.5s` |
| **UI Responsiveness** | Severe freezing / lag | Smooth & instant |

### 📥 Download & Quick Start (Windows)

You don't need to install Rust or Node.js to use TurboWeb:
1. Go to the **[Releases](../../releases)** page.
2. Download the latest **`turboweb.exe`** (portable) or **`.msi`** installer.
3. Double-click to launch immediately.

### 🛠️ Build from Source

```bash
# Clone the repository
git clone https://github.com/kudiron/TurboWeb
cd TurboWeb

# Install frontend dependencies
npm install

# Run in development mode
npm run tauri dev

# Build production executable (.exe)
npm run tauri build
```

---

## 🇹🇷 Türkçe

**TurboWeb**, **Tauri v2 (Rust + WebView2)** altyapısıyla geliştirilmiş ultra hafif ve yüksek performanslı bir masaüstü tarayıcıdır. Uzun yapay zeka sohbetlerinde (Google Arama AI Modu, ChatGPT, Claude vb.) ve sonsuz kaydırmalı web sitelerinde biriken devasa DOM (HTML düğümü) yükünün yol açtığı tarayıcı donmalarını, yüksek RAM tüketimini ve geç açılma sorunlarını ortadan kaldırmak için tasarlanmıştır.

### 🚀 Öne Çıkan Özellikler

* **Gerçek Zamanlı DOM Temizleme ve Sanallaştırma (`optimizer.js`):** Sayfa değişimlerini anlık izleyerek son aktif mesajları korur, yukarıda kalan eski ağır HTML bloklarını DOM'dan temizler. **130.000+ DOM düğümünü 5.000'in altına** indirerek açılış süresini **7,5 kata kadar** hızlandırır.
* **Kod Bloğu Düzleştirici:** İç içe geçmiş on binlerce `<span>` etiketi üreten renklendirilmiş `<pre>` ve `<code>` bloklarını hafif düz metne dönüştürür.
* **SPA Uyumlu Canlı Yüklenme Kronometresi:** Sayfa yenilenmeden gerçekleşen sohbet geçişlerini (`pushState` / `popstate`) algılar ve sayfanın tam kullanıma hazır olduğu süreyi milimetrik olarak ölçer.
* **Sürüklenebilir Kontrol Paneli (HUD):** Canlı DOM sayacı, arşivlenen blok sayısı, tek tıkla agresif temizlik, sohbet geçmişini `.txt` olarak indirme ve Turbo Modu aç/kapat anahtarı içerir.
* **Çoklu Sekme ve Chrome Tarzı Arayüz:** Çoklu sekme şeridi, dinamik açılır arama/URL geçmişi kutusu ile giriş sayfaları (`https://google.com`) ve normal arama sonuçları için akıllı koruma sunar.
* **Düşük Sistem Tüketimi:** Harici ağır bir Chromium motoru yerine işletim sisteminin yerleşik WebView2 bileşenini kullandığı için boyutu **10 MB altındadır** ve bilgisayarı yormaz.

### 📊 Gerçek Test Karşılaştırması (100+ Mesajlık Dev AI Sohbeti)

| Ölçüt | Standart Tarayıcı | TurboWeb (Optimize) |
| :--- | :--- | :--- |
| **Aktif DOM Düğümü** | `131.785 node` | `~4.900 node` |
| **Tam Açılış / Kullanılabilirlik Süresi** | `03 dk 47.3 sn` | `00 dk 30.5 sn` |
| **Arayüz Akıcılığı** | Ciddi donma ve kasma | Akıcı ve anında tepki |

### 📥 İndirme ve Hızlı Başlangıç (Windows)

TurboWeb'i kullanmak için Rust veya Node.js kurmanıza gerek yoktur:
1. Sağ taraftaki **[Releases](../../releases)** sayfasına gidin.
2. En güncel **`turboweb.exe`** (kurulumsuz) veya **`.msi`** kurulum dosyasını indirin.
3. Çift tıklayarak doğrudan çalıştırın.

### 🛠️ Kaynak Koddan Derleme

```bash
# Depoyu klonlayın
git clone https://github.com/kudiron/TurboWeb
cd TurboWeb

# Ön yüz bağımlılıklarını yükleyin
npm install

# Geliştirme modunda çalıştırın
npm run tauri dev

# Kalıcı .exe dosyası olarak derleyin
npm run tauri build
```

---

## 📂 Project Structure / Proje Yapısı

```text
turboweb/
├── src/
│   ├── index.html        # Multi-tab toolbar & dynamic autocomplete / Çoklu sekme ve geçmiş arayüzü
│   └── optimizer.js      # DOM virtualization & performance engine / DOM temizleme ve hız motoru
├── src-tauri/
│   ├── src/
│   │   ├── lib.rs        # Tauri v2 core & multi-webview tab manager / Çekirdek ve sekme yöneticisi
│   │   └── toolbar.rs    # Dynamic overlay resizing / Dinamik açılır liste boyutlandırma
│   ├── capabilities/
│   │   └── default.json  # WebView security permissions / Güvenlik izinleri
│   ├── Cargo.toml        # Rust dependencies / Rust bağımlılıkları
│   └── tauri.conf.json   # Tauri configuration / Uygulama yapılandırması
└── package.json
```

## 📄 License / Lisans

Licensed under the [GNU General Public License v3.0 (GPL-3.0)](LICENSE).


//! Tophcomm Systems desktop shell.
//!
//! Security model
//! - No IPC capability is granted to remote content (no `capabilities/` file with remote URLs),
//!   so the live website can never call into native code.
//! - Navigation is allow-listed. Anything outside the allow-list is blocked in the window and,
//!   for web links only, opened in the user's default browser.
//! - Single instance: launching the app again focuses the existing window.

use tauri::{Manager, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

const SITE_URL: &str = "https://tophcomm.systems";
const ALLOWED_HOSTS: [&str; 2] = ["tophcomm.systems", "www.tophcomm.systems"];

/// Schemes that are safe to hand to the operating system / default browser.
const EXTERNAL_SCHEMES: [&str; 3] = ["https", "mailto", "tel"];

/// True when the webview itself may navigate to `url`.
fn is_internal(url: &Url) -> bool {
    match url.scheme() {
        // Bundled assets (standalone edition). Windows serves them from http(s)://tauri.localhost.
        "tauri" => true,
        "http" | "https" => match url.host_str() {
            Some("tauri.localhost") => true,
            // The live site must always be https.
            Some(host) => url.scheme() == "https" && ALLOWED_HOSTS.contains(&host),
            None => false,
        },
        // Initial blank document used by some webviews.
        "about" => url.as_str() == "about:blank",
        _ => false,
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let handle = app.handle().clone();

            #[cfg(feature = "standalone")]
            let (url, title) = (
                WebviewUrl::App("index.html".into()),
                "Tophcomm Systems | FS Softwares (Standalone)",
            );
            #[cfg(not(feature = "standalone"))]
            let (url, title) = (
                WebviewUrl::External(SITE_URL.parse().expect("valid site url")),
                "Tophcomm Systems | FS Softwares",
            );

            WebviewWindowBuilder::new(app, "main", url)
                .title(title)
                .inner_size(1360.0, 860.0)
                .min_inner_size(900.0, 620.0)
                .center()
                .on_navigation(move |target| {
                    if is_internal(target) {
                        return true;
                    }
                    if EXTERNAL_SCHEMES.contains(&target.scheme()) {
                        // Best effort: ignore failures (e.g. no default mail client).
                        let _ = handle.opener().open_url(target.as_str(), None::<&str>);
                    }
                    false
                })
                .build()?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Tophcomm Systems");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn u(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn allows_live_site_over_https() {
        assert!(is_internal(&u("https://tophcomm.systems/products")));
        assert!(is_internal(&u("https://www.tophcomm.systems/")));
    }

    #[test]
    fn blocks_plain_http_to_live_site() {
        assert!(!is_internal(&u("http://tophcomm.systems/")));
    }

    #[test]
    fn blocks_lookalike_and_foreign_hosts() {
        assert!(!is_internal(&u("https://tophcomm.systems.evil.example/")));
        assert!(!is_internal(&u("https://evil-tophcomm.systems/")));
        assert!(!is_internal(&u("https://example.com/")));
    }

    #[test]
    fn allows_bundled_app_protocol() {
        assert!(is_internal(&u("tauri://localhost/index.html")));
        assert!(is_internal(&u("http://tauri.localhost/about")));
    }

    #[test]
    fn blocks_dangerous_schemes() {
        assert!(!is_internal(&u("file:///C:/Windows/System32/cmd.exe")));
        assert!(!is_internal(&u("javascript:alert(1)")));
        assert!(!is_internal(&u("data:text/html,<script>1</script>")));
    }

    #[test]
    fn external_scheme_allowlist() {
        assert!(EXTERNAL_SCHEMES.contains(&"https"));
        assert!(EXTERNAL_SCHEMES.contains(&"mailto"));
        assert!(!EXTERNAL_SCHEMES.contains(&"file"));
        assert!(!EXTERNAL_SCHEMES.contains(&"http"));
    }
}

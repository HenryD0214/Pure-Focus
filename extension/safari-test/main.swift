// Runs the packaged blocker in WebKit, the engine and extension system Safari uses (macOS 15.4 or later).
//   swiftc -swift-version 5 main.swift -o blocker-test && ./blocker-test <unzipped extension folder>
// Loads the live app, starts a session and opens listed sites, first with access to purefocus.me only, then to all.
import AppKit
import WebKit

final class Tab: NSObject, WKWebExtensionTab, WKNavigationDelegate {
  weak var host: Host!
  var web: WKWebView
  var failure: String?
  init(_ host: Host) { self.host = host; web = host.pageView(); super.init(); web.navigationDelegate = self }
  func window(for c: WKWebExtensionContext) -> (any WKWebExtensionWindow)? { host }
  func webView(for c: WKWebExtensionContext) -> WKWebView? { web }
  func url(for c: WKWebExtensionContext) -> URL? { web.url }
  func title(for c: WKWebExtensionContext) -> String? { web.title }
  func isSelected(for c: WKWebExtensionContext) -> Bool { host.active === self }
  func activate(for c: WKWebExtensionContext, completionHandler: @escaping ((any Error)?) -> Void) { host.select(self); completionHandler(nil) }
  func loadURL(_ url: URL, for c: WKWebExtensionContext, completionHandler: @escaping ((any Error)?) -> Void) { go(url); completionHandler(nil) }
  func go(_ url: URL) {
    failure = nil
    let ext = url.scheme == host.context.baseURL.scheme
    let isExt = web.url?.scheme == host.context.baseURL.scheme
    if ext != isExt {           // a browser gives extension pages their own kind of view
      web.navigationDelegate = nil
      web = ext ? WKWebView(frame: host.rect, configuration: host.context.webViewConfiguration!) : host.pageView()
      web.navigationDelegate = self
      host.show(self)
    }
    web.load(URLRequest(url: url))
  }
  // An extension page can't move on to a website in the same view here, so swap views as Safari does.
  func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
    if let u = a.request.url, a.targetFrame?.isMainFrame == true, u.scheme == "https", w.url?.scheme == host.context.baseURL.scheme {
      decisionHandler(.cancel); DispatchQueue.main.async { self.go(u) }; return
    }
    decisionHandler(.allow)
  }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: any Error) { failure = e.localizedDescription }
  func webView(_ w: WKWebView, didCommit n: WKNavigation!) { host.controller.didChangeTabProperties([.URL, .title], for: self) }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { host.controller.didChangeTabProperties([.URL, .title, .loading], for: self) }
  var at: String { (web.url?.absoluteString ?? "nothing") + (failure.map { " [" + $0 + "]" } ?? "") }
}

final class Host: NSObject, WKWebExtensionWindow, WKWebExtensionControllerDelegate {
  let rect = NSRect(x: 0, y: 0, width: 1200, height: 800)
  let controller = WKWebExtensionController(configuration: .nonPersistent())
  var context: WKWebExtensionContext!
  var all: [Tab] = []
  var active: Tab?
  lazy var window = NSWindow(contentRect: rect, styleMask: [.titled], backing: .buffered, defer: false)
  func pageView() -> WKWebView {
    let c = WKWebViewConfiguration(); c.webExtensionController = controller; c.websiteDataStore = .nonPersistent()
    return WKWebView(frame: rect, configuration: c)
  }
  func tabs(for c: WKWebExtensionContext) -> [any WKWebExtensionTab] { all }
  func activeTab(for c: WKWebExtensionContext) -> (any WKWebExtensionTab)? { active }
  func webExtensionController(_ x: WKWebExtensionController, openWindowsFor c: WKWebExtensionContext) -> [any WKWebExtensionWindow] { [self] }
  func webExtensionController(_ x: WKWebExtensionController, focusedWindowFor c: WKWebExtensionContext) -> (any WKWebExtensionWindow)? { self }
  func show(_ t: Tab) { if active === t { window.contentView = t.web } }
  func select(_ t: Tab) { let old = active; active = t; show(t); controller.didActivateTab(t, previousActiveTab: old) }
  func open(_ u: String) -> Tab { let t = Tab(self); all.append(t); controller.didOpenTab(t); select(t); t.go(URL(string: u)!); return t }
}

var failed = 0
func ok(_ name: String, _ v: Bool, _ detail: String = "") { print(v ? "ok  " : "FAIL", name, v ? "" : detail); if !v { failed += 1 } }
func pause(_ s: Double) async { try? await Task.sleep(nanoseconds: UInt64(s * 1e9)) }
func until(_ s: Double = 8, _ f: () async -> Bool) async -> Bool {
  let end = Date().addingTimeInterval(s); while Date() < end { if await f() { return true }; await pause(0.2) }; return false
}
@MainActor func js(_ w: WKWebView, _ code: String) async -> String {
  do { return "\(try await w.callAsyncJavaScript(code, arguments: [:], in: nil, contentWorld: .page) ?? "null")" } catch { return "error: \(error)" }
}

@MainActor func run() async throws {
  let host = Host()
  host.controller.delegate = host
  let ext = try await WKWebExtension(resourceBaseURL: URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true))
  print("manifest errors:", ext.errors.map { $0.localizedDescription })
  let ctx = WKWebExtensionContext(for: ext); host.context = ctx
  ctx.hasAccessToPrivateData = true   // temporary storage counts as private browsing
  for p in ext.requestedPermissions { ctx.setPermissionStatus(.grantedExplicitly, for: p) }
  ctx.setPermissionStatus(.grantedExplicitly, for: try WKWebExtension.MatchPattern(string: "https://purefocus.me/*"))
  try host.controller.load(ctx)
  host.window.orderFrontRegardless()
  do { try await ctx.loadBackgroundContent(); ok("background starts", true) } catch { ok("background starts", false, "\(error)") }
  host.controller.didOpenWindow(host); host.controller.didFocusWindow(host)

  let app = host.open("https://purefocus.me/app.html")
  ok("app loads", await until(25) { await js(app.web, "return typeof Guard !== 'undefined' && document.readyState === 'complete'") == "1" }, app.at)
  ok("page sees the blocker", await until { await js(app.web, "return Guard.blocker.present") == "1" }, await js(app.web, "return JSON.stringify([Guard.blocker, document.documentElement.dataset.pfBlocker || null])"))
  _ = await js(app.web, """
    Demo.end(); const e = (d) => ({ ...GuardRules.normaliseEntry(d), id: GuardRules.normaliseEntry(d).key, name: d, block: true });
    Store.setSetting('guardList', [e('youtube.com'), e('example.org')]); Store.setSetting('guardEnabled', true); Store.setSetting('blockEnabled', true);
    """)
  await pause(1)
  let pop = WKWebView(frame: host.rect, configuration: ctx.webViewConfiguration!)
  pop.load(URLRequest(url: ctx.baseURL.appendingPathComponent("popup.html")))
  await pause(2)
  let text = "return document.body.innerText.replace(/\\s+/g, ' ')"
  print("popup before:", await js(pop, text))
  ok("popup shows the list", await js(pop, text).contains("example.org"))
  _ = await js(app.web, "Timer.start()")
  await pause(2)
  let dump = "const o = await chrome.storage.local.get('pf'); let r; try { r = await chrome.declarativeNetRequest.getDynamicRules() } catch (e) { r = String(e) } return JSON.stringify([o.pf || null, r])"
  print("state:", await js(pop, dump))
  for grant in [false, true] {
    let when = grant ? " (site access)" : " (no site access)"
    if grant { ctx.setPermissionStatus(.grantedExplicitly, for: try WKWebExtension.MatchPattern(string: "*://*/*")); await pause(1) }
    for u in ["https://www.youtube.com/", "https://example.org/"] {
      let t = host.open(u); await pause(5)
      ok("blocked " + u + when, grant ? (t.web.title ?? "").contains("can wait") : t.failure != nil || (t.web.title ?? "").contains("can wait"), t.at)
      print("   ", t.at, "|", t.web.title ?? "")
    }
    let free = host.open("https://example.com/"); await pause(3)
    ok("unlisted opens" + when, free.web.title == "Example Domain", free.at)
  }
  // the one free pass, used as necessary for the task: the site opens and its time stays in the zone
  let p = host.open("https://www.youtube.com/"); await pause(4)
  print("passes:", await js(p.web, "return document.getElementById('passCap').textContent"))
  let drift = "const s = Guard.snapshot(); return s ? [s.taskSec, s.distractSec, s.taskPasses, s.driftPasses].join(' ') : 'none'"
  _ = await js(p.web, "document.getElementById('holdTask').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))")
  ok("pass opens the site", await until(10) { p.web.url?.host?.hasSuffix("youtube.com") == true }, p.at)
  await pause(2); let d1 = await js(app.web, drift).split(separator: " ").map { Int($0) ?? -1 }
  await pause(5); let d2 = await js(app.web, drift).split(separator: " ").map { Int($0) ?? -1 }
  print("   task, distracted, task passes, distracted passes:", d1, d2)
  ok("necessary pass stays in the zone", d1.count == 4 && d2.count == 4 && d2[0] > d1[0] && d2[1] == d1[1] && d2[2] == 1 && d2[3] == 0)
  let q = host.open("https://example.org/"); await pause(4)
  ok("no second pass on the free plan", await js(q.web, "return String(getComputedStyle(document.getElementById('passWrap')).display === 'none' && !document.getElementById('noPass').hidden)") == "true", q.at)
  host.select(app)
  _ = await js(app.web, "Timer.pause()"); await pause(2)
  let after = host.open("https://example.org/"); await pause(3)
  ok("opens when paused", after.web.title == "Example Domain", after.at)
  print("extension errors:", ctx.errors.map { $0.localizedDescription })
  print(failed == 0 ? "all passed" : "\(failed) failed"); exit(failed == 0 ? 0 : 1)
}
NSApplication.shared.setActivationPolicy(.accessory)
Task { @MainActor in do { try await run() } catch { print("stopped:", error); exit(2) } }
NSApplication.shared.run()

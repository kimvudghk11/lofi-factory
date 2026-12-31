// lofi-factory 윈도우 앱. 서버를 켜고 전용 창을 연다. 창을 닫아도 트레이에 남아 곡을 계속 만든다.
// 윈도우에 들어 있는 csc.exe로 만들기 때문에 C# 5 문법만 쓴다. 만드는 법: npm run app
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using System.Windows.Forms;

static class App {
  static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
  static readonly string Port = Environment.GetEnvironmentVariable("PORT") ?? "4321";
  static readonly string Url = "http://127.0.0.1:" + Port + "/";
  static readonly string LogFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "lofi-factory", "app.log");
  static Process server;
  static NotifyIcon tray;

  [STAThread]
  static void Main() {
    bool first;
    using (new Mutex(true, "lofi-factory-app-" + Port, out first)) {
      Application.EnableVisualStyles();
      Directory.CreateDirectory(Path.GetDirectoryName(LogFile));
      if (!first) { if (IsOurs()) OpenWindow(); return; }
      var menu = new ContextMenuStrip();
      menu.Items.Add("열기", null, delegate { OpenWindow(); });
      menu.Items.Add("끄기", null, delegate { Quit(); });
      tray = new NotifyIcon { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath), Text = "lofi-factory", Visible = true, ContextMenuStrip = menu };
      tray.DoubleClick += delegate { OpenWindow(); };
      try {
        if (!IsOurs()) Start();
        OpenWindow();
        Application.Run();
      } catch (Exception e) {
        MessageBox.Show(e.Message + "\n\n기록: " + LogFile, "lofi-factory", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        Stop();
      }
      tray.Visible = false;
    }
  }

  static string Get(string path) {
    try {
      var r = (HttpWebRequest)WebRequest.Create(Url + path);
      r.Timeout = 2000;
      r.Proxy = null;
      using (var s = new StreamReader(r.GetResponse().GetResponseStream(), Encoding.UTF8)) return s.ReadToEnd();
    } catch (Exception) { return ""; }
  }
  static bool IsOurs() { return Get("").Contains("<title>lofi-factory</title>"); }

  static Process Node(string args) {
    var p = new Process();
    p.StartInfo = new ProcessStartInfo("node", args) {
      WorkingDirectory = Root, UseShellExecute = false, CreateNoWindow = true,
      RedirectStandardOutput = true, RedirectStandardError = true,
      StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
    };
    DataReceivedEventHandler log = delegate(object o, DataReceivedEventArgs e) {
      if (e.Data != null) lock (LogFile) File.AppendAllText(LogFile, e.Data + "\r\n");
    };
    p.OutputDataReceived += log;
    p.ErrorDataReceived += log;
    try { p.Start(); } catch (Exception) { throw new Exception("Node를 찾지 못했어요. Node 24 이상을 설치해 주세요."); }
    p.BeginOutputReadLine();
    p.BeginErrorReadLine();
    return p;
  }

  /** npm start와 같다. 화면을 새로 만든 다음 서버를 켠다. */
  static void Start() {
    File.WriteAllText(LogFile, "");
    var build = Node("node_modules/vite/bin/vite.js build client");
    build.WaitForExit();
    if (build.ExitCode != 0) throw new Exception("화면을 만들지 못했어요.");
    server = Node("src/server.ts");
    for (var i = 0; i < 60; i++) {
      if (IsOurs()) return;
      if (server.HasExited) throw new Exception("앱을 켜지 못했어요. 다른 프로그램이 " + Port + "번 포트를 쓰고 있을 수 있어요.");
      Thread.Sleep(500);
    }
    throw new Exception("앱이 30초 안에 켜지지 않았어요.");
  }

  static void OpenWindow() {
    var data = Path.Combine(Path.GetDirectoryName(LogFile), "window");
    var args = "--app=" + Url + " --user-data-dir=\"" + data + "\" --no-first-run --no-default-browser-check --window-size=1480,920";
    foreach (var folder in new[] { Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.ProgramFiles })
      foreach (var exe in new[] { @"Microsoft\Edge\Application\msedge.exe", @"Google\Chrome\Application\chrome.exe" }) {
        var path = Path.Combine(Environment.GetFolderPath(folder), exe);
        if (File.Exists(path)) { Process.Start(path, args); return; }
      }
    Process.Start(Url); // 엣지도 크롬도 없으면 기본 브라우저로 연다
  }

  static void Quit() {
    var jobs = Get("api/jobs");
    var working = jobs.Contains("\"state\":\"running\"") || jobs.Contains("\"state\":\"queued\"");
    if (server != null && working && MessageBox.Show(
      "지금 만드는 작업이 있어요. 끄면 남은 주문이 사라져요. 그래도 끌까요?", "lofi-factory",
      MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
    Stop();
    Application.Exit();
  }
  /** 이 앱이 켠 서버만 끈다. 다른 곳에서 켠 서버는 그대로 둔다. */
  static void Stop() {
    if (server != null && !server.HasExited) server.Kill();
  }
}

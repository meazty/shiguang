using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Shiguang.Desktop
{
    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            using (var mutex = new Mutex(true, "Shiguang.Desktop.SingleInstance", out var created))
            {
                if (!created)
                {
                    MessageBox.Show("拾光已经在运行。", "拾光", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new MainForm());
            }
        }
    }

    internal sealed class MainForm : Form
    {
        private readonly string _baseDir;
        private readonly string _dataDir;
        private readonly string _logPath;
        private Process _server;
        private WebView2 _webView;
        private int _port;

        public MainForm()
        {
            _baseDir = AppDomain.CurrentDomain.BaseDirectory;
            _dataDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Shiguang");
            Directory.CreateDirectory(_dataDir);
            Directory.CreateDirectory(Path.Combine(_dataDir, "logs"));
            _logPath = Path.Combine(_dataDir, "logs", "desktop.log");

            Text = "拾光";
            AutoScaleMode = AutoScaleMode.None;
            ClientSize = new Size(1440, 900);
            MinimumSize = new Size(1080, 720);
            StartPosition = FormStartPosition.CenterScreen;
            WindowState = FormWindowState.Maximized;
            BackColor = Color.FromArgb(247, 246, 242);
            Shown += OnShown;
            FormClosing += OnClosing;
        }

        private async void OnShown(object sender, EventArgs e)
        {
            try
            {
                _port = FindFreePort();
                StartServer();
                await WaitForServerAsync();

                var webViewData = Path.Combine(_dataDir, "WebView2");
                Directory.CreateDirectory(webViewData);
                var environment = await CoreWebView2Environment.CreateAsync(null, webViewData);

                _webView = new WebView2
                {
                    Dock = DockStyle.Fill,
                    DefaultBackgroundColor = Color.FromArgb(247, 246, 242),
                };
                Controls.Add(_webView);
                _webView.Bounds = ClientRectangle;
                Resize += (_, __) =>
                {
                    if (_webView != null) _webView.Bounds = ClientRectangle;
                };
                await _webView.EnsureCoreWebView2Async(environment);
                _webView.Bounds = ClientRectangle;
                _webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
                _webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
                _webView.CoreWebView2.NewWindowRequested += (_, args) =>
                {
                    args.Handled = true;
                    try
                    {
                        Process.Start(new ProcessStartInfo(args.Uri) { UseShellExecute = true });
                    }
                    catch
                    {
                        // Ignore malformed external URLs.
                    }
                };
                _webView.CoreWebView2.Navigate($"http://127.0.0.1:{_port}");
            }
            catch (Exception error)
            {
                Log(error.ToString());
                MessageBox.Show(
                    "拾光启动失败：\r\n\r\n" + error.Message +
                    "\r\n\r\n日志：" + _logPath,
                    "拾光",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                Close();
            }
        }

        private void StartServer()
        {
            var appDir = Path.Combine(_baseDir, "app");
            var serverJs = Path.Combine(appDir, "server.js");
            if (!File.Exists(serverJs))
            {
                throw new FileNotFoundException("缺少 app\\server.js，请重新安装。", serverJs);
            }

            var bundledNode = Path.Combine(_baseDir, "runtime", "node.exe");
            var node = File.Exists(bundledNode) ? bundledNode : "node.exe";
            var info = new ProcessStartInfo
            {
                FileName = node,
                Arguments = "\"" + serverJs + "\"",
                WorkingDirectory = appDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden,
                RedirectStandardError = true,
                RedirectStandardOutput = true,
            };
            info.EnvironmentVariables["PORT"] = _port.ToString();
            info.EnvironmentVariables["HOSTNAME"] = "127.0.0.1";
            info.EnvironmentVariables["NODE_ENV"] = "production";
            info.EnvironmentVariables["NEXT_TELEMETRY_DISABLED"] = "1";

            _server = new Process { StartInfo = info, EnableRaisingEvents = true };
            _server.OutputDataReceived += (_, args) => Log(args.Data);
            _server.ErrorDataReceived += (_, args) => Log(args.Data);
            _server.Start();
            _server.BeginOutputReadLine();
            _server.BeginErrorReadLine();
        }

        private async Task WaitForServerAsync()
        {
            for (var attempt = 0; attempt < 120; attempt++)
            {
                if (_server != null && _server.HasExited)
                {
                    throw new InvalidOperationException("本地服务已退出，端口可能被占用。");
                }

                try
                {
                    using (var client = new TcpClient())
                    {
                        await client.ConnectAsync(IPAddress.Loopback, _port);
                        return;
                    }
                }
                catch
                {
                    await Task.Delay(250);
                }
            }

            throw new TimeoutException("本地服务启动超时。");
        }

        private static int FindFreePort()
        {
            var listener = new TcpListener(IPAddress.Loopback, 0);
            listener.Start();
            var port = ((IPEndPoint)listener.LocalEndpoint).Port;
            listener.Stop();
            return port;
        }

        private void Log(string line)
        {
            if (string.IsNullOrWhiteSpace(line))
            {
                return;
            }

            try
            {
                File.AppendAllText(
                    _logPath,
                    DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + line + Environment.NewLine,
                    Encoding.UTF8);
            }
            catch
            {
                // Logging must never break startup.
            }
        }

        private void OnClosing(object sender, FormClosingEventArgs e)
        {
            try
            {
                if (_server != null && !_server.HasExited)
                {
                    _server.Kill();
                    _server.WaitForExit(3000);
                }
            }
            catch
            {
                // Ignore shutdown races.
            }
        }
    }
}

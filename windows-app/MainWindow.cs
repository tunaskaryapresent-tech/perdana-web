using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace Perdana
{
    internal sealed class MainWindow : BrowserWindow
    {
        private const string RuntimeUrl = "https://developer.microsoft.com/microsoft-edge/webview2/";

        private readonly TableLayoutPanel offlinePanel;

        internal MainWindow()
        {
            Size = new Size(1280, 820);
            WindowState = FormWindowState.Maximized;
            offlinePanel = BuildOfflinePanel();
            Controls.Add(offlinePanel);
            offlinePanel.BringToFront();
        }

        protected override async void OnLoad(EventArgs e)
        {
            base.OnLoad(e);
            var dataFolder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PERDANA");
            try
            {
                await PrepareAsync(await CoreWebView2Environment.CreateAsync(null, dataFolder));
            }
            catch (WebView2RuntimeNotFoundException)
            {
                var answer = MessageBox.Show(
                    this,
                    "Komputer ini belum memiliki Microsoft Edge WebView2 Runtime yang dibutuhkan PERDANA.\n\n"
                    + "Buka halaman unduhan resmi Microsoft sekarang? Setelah terpasang, buka PERDANA lagi.",
                    AppTitle, MessageBoxButtons.YesNo, MessageBoxIcon.Information);
                if (answer == DialogResult.Yes) Links.OpenExternally(RuntimeUrl);
                Close();
                return;
            }
            catch (Exception) when (IsDisposed)
            {
                return;
            }
            catch (Exception error)
            {
                MessageBox.Show(this, "PERDANA tidak dapat dibuka.\n\n" + error.Message,
                    AppTitle, MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
                return;
            }

            var core = View.CoreWebView2;
            core.NavigationCompleted += (_, args) => ShowOffline(IsConnectionFailure(args));
            core.ProcessFailed += (_, args) =>
            {
                if (args.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload();
                else if (args.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) Close();
            };
            core.Navigate(Links.HomeUrl);
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == Program.ShowMessage)
            {
                if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Maximized;
                Activate();
            }
            base.WndProc(ref m);
        }

        private static bool IsConnectionFailure(CoreWebView2NavigationCompletedEventArgs e) =>
            !e.IsSuccess
            && e.HttpStatusCode == 0
            // Dua status ini juga muncul saat tautan dibuka di luar aplikasi atau diunduh.
            && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled
            && e.WebErrorStatus != CoreWebView2WebErrorStatus.ConnectionAborted;

        private void ShowOffline(bool offline)
        {
            offlinePanel.Visible = offline;
            View.Visible = !offline;
        }

        private TableLayoutPanel BuildOfflinePanel()
        {
            var title = new Label
            {
                Text = "PERDANA belum bisa dihubungi",
                Font = new Font("Segoe UI", 16F, FontStyle.Bold),
                AutoSize = true,
                Anchor = AnchorStyles.None,
            };
            var message = new Label
            {
                Text = "Periksa sambungan internet komputer ini, lalu coba lagi.",
                Font = new Font("Segoe UI", 10F),
                AutoSize = true,
                Anchor = AnchorStyles.None,
                Margin = new Padding(0, 8, 0, 16),
            };
            var retry = new Button
            {
                Text = "Coba lagi",
                Font = new Font("Segoe UI", 10F, FontStyle.Bold),
                ForeColor = Color.White,
                BackColor = Color.FromArgb(0x81, 0x13, 0x17),
                FlatStyle = FlatStyle.Flat,
                AutoSize = true,
                Padding = new Padding(16, 6, 16, 6),
                Anchor = AnchorStyles.None,
            };
            retry.Click += (_, _) => View.CoreWebView2.Navigate(Links.HomeUrl);

            var panel = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 5, Visible = false };
            panel.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            panel.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            panel.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            panel.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            panel.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            panel.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            panel.Controls.Add(title, 0, 1);
            panel.Controls.Add(message, 0, 2);
            panel.Controls.Add(retry, 0, 3);
            return panel;
        }
    }
}

using System;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Perdana
{
    /// <summary>Jendela berisi halaman PERDANA. Dipakai jendela utama dan jendela dokumen.</summary>
    internal class BrowserWindow : Form
    {
        protected const string AppTitle = "PERDANA — KPU Kabupaten Sukabumi";

        protected readonly WebView2 View = new() { Dock = DockStyle.Fill };
        private CoreWebView2Environment? environment;

        internal BrowserWindow()
        {
            Text = AppTitle;
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            AutoScaleMode = AutoScaleMode.Dpi;
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(1100, 760);
            MinimumSize = new Size(420, 480);
            BackColor = Color.FromArgb(0xFC, 0xF8, 0xF8);
            Controls.Add(View);
        }

        protected async Task PrepareAsync(CoreWebView2Environment env)
        {
            environment = env;
            await View.EnsureCoreWebView2Async(env);
            var core = View.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.UserAgent += " PERDANA-Windows/" + Application.ProductVersion;

            core.NavigationStarting += (_, e) =>
            {
                if (Links.IsInternal(e.Uri)) return;
                e.Cancel = true;
                Links.OpenExternally(e.Uri);
            };
            core.NewWindowRequested += OnNewWindowRequested;
            core.PermissionRequested += (_, e) =>
            {
                if (e.PermissionKind == CoreWebView2PermissionKind.Notifications)
                {
                    e.State = Links.IsPerdana(e.Uri) ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
                }
            };
        }

        private async void OnNewWindowRequested(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
            if (!Links.IsInternal(e.Uri))
            {
                Links.OpenExternally(e.Uri);
                return;
            }

            using var deferral = e.GetDeferral();
            var window = new BrowserWindow();
            try
            {
                window.Show();
                await window.PrepareAsync(environment!);
                window.View.CoreWebView2.WindowCloseRequested += (_, _) => window.Close();
                e.NewWindow = window.View.CoreWebView2;
            }
            catch (Exception) when (window.IsDisposed)
            {
                // Jendela sudah ditutup pengguna sebelum siap.
            }
        }
    }
}

using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace Perdana
{
    internal static class Program
    {
        // Nama yang sama diperiksa installer.nsi supaya aplikasi ditutup sebelum diperbarui.
        private const string MutexName = "PERDANA-KPU-Sukabumi";

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int RegisterWindowMessage(string message);

        [DllImport("user32.dll")]
        private static extern bool PostMessage(IntPtr window, int message, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool AllowSetForegroundWindow(int processId);

        internal static readonly int ShowMessage = RegisterWindowMessage("PERDANA-KPU-Sukabumi-Show");

        [STAThread]
        private static void Main()
        {
            using var mutex = new Mutex(true, MutexName, out var firstInstance);
            if (!firstInstance)
            {
                AllowSetForegroundWindow(-1);
                PostMessage(new IntPtr(0xffff), ShowMessage, IntPtr.Zero, IntPtr.Zero);
                return;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainWindow());
        }
    }
}

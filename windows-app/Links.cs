using System;
using System.ComponentModel;
using System.Diagnostics;

namespace Perdana
{
    internal static class Links
    {
        internal const string HomeUrl = "https://perdana-web.vercel.app/";
        private const string Host = "perdana-web.vercel.app";

        internal static bool IsPerdana(string url) =>
            Uri.TryCreate(url, UriKind.Absolute, out var uri)
            && uri.Scheme == Uri.UriSchemeHttps
            && string.Equals(uri.Host, Host, StringComparison.OrdinalIgnoreCase);

        /// <summary>Halaman kosong atau berkas yang dibuat PERDANA sendiri, bukan alamat situs lain.</summary>
        internal static bool IsInternal(string url) =>
            IsPerdana(url)
            || url.StartsWith("about:", StringComparison.OrdinalIgnoreCase)
            || url.StartsWith("blob:" + HomeUrl, StringComparison.OrdinalIgnoreCase);

        internal static void OpenExternally(string url)
        {
            // Hanya jenis tautan biasa, supaya halaman tidak bisa menjalankan program lain di komputer.
            if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)) return;
            if (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeMailto) return;
            try
            {
                Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
            }
            catch (Win32Exception)
            {
                // Tidak ada aplikasi untuk membuka tautan ini.
            }
        }
    }
}

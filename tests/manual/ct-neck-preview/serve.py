"""Serve the unpublished neck draft inside the ordinary RadHelper shell."""
from functools import partial
from io import BytesIO
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from sys import argv
from urllib.parse import urlsplit

DRAFT = Path(__file__).resolve().parent
ROOT = DRAFT.parents[2]
PREVIEW = "/tests/manual/ct-neck-preview/"



class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = urlsplit(self.path).path
        if path == PREVIEW or path == PREVIEW + "index.html":
            html = (ROOT / "index.html").read_text()
            html = html.replace("<head>", f"""<head>
<base href="/">
<meta name="robots" content="noindex, nofollow">
<script>
  const draftUrl = new URL(location.href);
  if (!draftUrl.searchParams.has("protocol") || draftUrl.searchParams.get("protocol") === "ct-neck-preview") {{
    draftUrl.searchParams.set("protocol", "ct-neck");
    history.replaceState(null, "", draftUrl);
  }}
</script>""", 1)
            marker = '<script src="assets/js/neck-template.js"></script>'
            html = html.replace(marker, marker + f'\n<script src="{PREVIEW}sample.js"></script>', 1)
            return self.preview_response(html, "text/html")
        return super().send_head()

    def preview_response(self, value, mime):
        content = value.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", f"{mime}; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        return BytesIO(content)


if __name__ == "__main__":
    port = int(argv[1]) if len(argv) > 1 else 4185
    with ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=ROOT)) as server:
        server.serve_forever()

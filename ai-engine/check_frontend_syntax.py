from html.parser import HTMLParser
from pathlib import Path
import subprocess
import tempfile


class InlineScripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts = []
        self.current = None

    def handle_starttag(self, tag, attrs):
        if tag.lower() != "script":
            return
        attrs = dict(attrs)
        if attrs.get("src"):
            return
        kind = attrs.get("type", "").lower()
        if kind and kind not in ("text/javascript", "application/javascript", "module"):
            return
        self.current = []

    def handle_data(self, data):
        if self.current is not None:
            self.current.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "script" and self.current is not None:
            self.scripts.append("".join(self.current))
            self.current = None


html = Path("site/public/index.html").read_text(encoding="utf-8")
parser = InlineScripts()
parser.feed(html)
if not parser.scripts:
    raise SystemExit("No inline JavaScript blocks found")

with tempfile.TemporaryDirectory() as tmp:
    checked = 0
    for index, source in enumerate(parser.scripts):
        if not source.strip():
            continue
        path = Path(tmp) / f"inline-{index}.js"
        path.write_text(source, encoding="utf-8")
        subprocess.run(["node", "--check", str(path)], check=True)
        checked += 1

print(f"Validated {checked} inline JavaScript blocks.")

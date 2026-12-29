"""Serve only dist/ on ephemeral loopback and exercise it in system WebKit."""

import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import threading
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
BASE = "/particle-replay/"


class StaticSite(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if not path.startswith(BASE):
            self.send_error(404)
            return
        self.path = "/" + path[len(BASE):]
        super().do_GET()

    def log_message(self, fmt, *args):
        if len(args) > 1 and str(args[1]) != "200":
            super().log_message(fmt, *args)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="Open the standalone HTML without a server.")
    parser.add_argument("--foreground", action="store_true",
                        help="Measure the production viewer on a visible display, without the test clock.")
    args = parser.parse_args()
    if not (ROOT / "dist/index.html").is_file():
        raise SystemExit("Build the app with npm run build before testing the production bundle.")
    artifacts = ROOT / "test-results"
    artifacts.mkdir(exist_ok=True)
    runner = artifacts / "webkit-runner"
    subprocess.run(["swiftc", "-module-cache-path", str(artifacts / "modules"),
                    "tests/webkit.swift", "-o", str(runner)], cwd=ROOT, check=True)
    if args.offline:
        for case, width, height in [("spectrum", 1024, 720), ("tracks-phone", 390, 844), ("method", 1024, 720)]:
            subprocess.run([str(runner), "offline", case, str(width), str(height)], cwd=ROOT, timeout=90, check=True)
        return
    handler = functools.partial(StaticSite, directory=str(ROOT / "dist"))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            cases = [("desktop", 1440, 900), ("laptop", 1024, 720),
                     ("moments", 1024, 720), ("moments-still", 320, 568),
                     ("mobile", 390, 844), ("empty", 375, 700),
                     ("retry", 1024, 768), ("first", 1440, 900),
                     ("method", 1024, 720), ("narrow", 320, 740),
                     ("guided", 1440, 960), ("guide-phone", 390, 844), ("guide-narrow", 320, 568),
                     ("guide-phone", 667, 320), ("guided", 1024, 720),
                     ("guide-nav", 768, 900), ("guide-nav", 320, 568),
                     ("first-phone", 390, 844), ("compare", 1440, 900),
                     ("compare-phone", 320, 740), ("compare-phone", 320, 568), ("compare-phone", 667, 320),
                     ("beams", 1440, 900),
                     ("reveal", 390, 844), ("track-display", 1440, 900),
                     ("track-display", 1024, 720), ("track-display", 768, 900),
                     ("tracks-phone", 390, 844), ("tracks-retry", 320, 740),
                     ("sequence", 1440, 900), ("sequence-phone", 390, 844),
                     ("first-play", 1440, 900), ("first-play", 320, 568),
                     ("invitation", 1440, 900), ("contact", 390, 844),
                     ("continue", 844, 390), ("continue-still", 320, 568),
                     ("card", 390, 844), ("card", 320, 568), ("spectrum", 1024, 720),
                     ("large-text", 320, 568), ("large-text", 768, 900), ("large-text", 1024, 720),
                     ("large-text-still", 320, 568), ("large-text-still", 390, 844),
                     ("large-text-still", 768, 900), ("large-text-still", 1024, 720),
                     ("moments-still", 390, 844), ("moments-still", 667, 320), ("moments", 320, 568),
                     ("angles", 1440, 900), ("angles-phone", 390, 844)]
            if args.foreground:
                cases = [("foreground", 1280, 800)]
            for name, width, height in cases:
                result = subprocess.run([str(runner), f"http://127.0.0.1:{server.server_port}{BASE}",
                                         name, str(width), str(height)], cwd=ROOT, timeout=90)
                if result.returncode:
                    raise SystemExit(result.returncode)
            print(f"{len(cases)}/{len(cases)} WebKit checks passed")
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    main()

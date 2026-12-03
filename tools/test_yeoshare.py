import json
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "yeoshare"

PROBE = """
const tool = await import(process.argv[1]);
const fakeReal = (file) => `/real/${file}`;
const attempt = (run) => {
  try {
    return { value: run() };
  } catch (error) {
    return { error: error.message };
  }
};
const reads = [];
const keys = tool.readKeys((args) => {
  reads.push(args);
  return args[0] === tool.KEY_ITEM
    ? "share-token\\n"
    : "CF_ACCESS_CLIENT_ID=id.access\\nCF_ACCESS_CLIENT_SECRET=se=cret\\n";
});
const options = { date: "", title: "Checkout", project: "", section: "wireframes" };
console.log(JSON.stringify({
  help: tool.HELP,
  sections: tool.SECTIONS,
  parse: {
    plain: tool.parseArgs(["a.html"]),
    report: tool.parseArgs(["--report", "a.html"]),
    wireframe: tool.parseArgs(["--wireframe", "--project", "Yeo-UX", "--title", "Nav", "--date", "2026-12-03", "a.html"]),
    exploration: tool.parseArgs(["--exploration", "a.html"]),
    deletion: tool.parseArgs(["--wireframe", "--delete", "https://yeoux.net/wireframes/x.html"]),
    help: tool.parseArgs(["a.html", "-h"]),
    clash: tool.parseArgs(["--report", "--wireframe", "a.html"]),
    badDate: tool.parseArgs(["--date", "03-12-2026", "a.html"]),
    badProject: tool.parseArgs(["--project", "yeo ux", "a.html"]),
    noValue: tool.parseArgs(["a.html", "--title"]),
    unknown: tool.parseArgs(["--draft", "a.html"]),
    twoFiles: tool.parseArgs(["a.html", "b.html"]),
    noFile: tool.parseArgs([]),
  },
  slugs: [
    "/home/u/repo/docs/Plan v2 (final).html",
    "/x/y/report.html",
    "/x/y/---.md",
    "/x/y/noext",
    "/x/y/a.verylongext",
  ].map((file) => tool.slugFor(file)),
  deletes: {
    wireframe: attempt(() => tool.deleteTarget("https://yeoux.net/wireframes/5d2a8c41-nav.html?x=1")),
    report: attempt(() => tool.deleteTarget("https://yeoux.net/reports/1-a.html")),
    exploration: attempt(() => tool.deleteTarget("https://yeoux.net/explorations/1-a.html")),
    file: attempt(() => tool.deleteTarget("draft.html", "wireframes", fakeReal)),
    otherHost: attempt(() => tool.deleteTarget("https://example.com/reports/1-a.html")),
    otherSection: attempt(() => tool.deleteTarget("https://yeoux.net/drafts/1-a.html")),
    nested: attempt(() => tool.deleteTarget("https://yeoux.net/reports/a/b")),
    dots: attempt(() => tool.deleteTarget("https://yeoux.net/reports/..")),
    credentials: attempt(() => tool.deleteTarget("https://me:pw@yeoux.net/reports/1-a.html")),
  },
  types: ["a.HTML", "a.png", "a.bin"].map((slug) => tool.contentType(slug)),
  url: tool.itemUrl("wireframes", "1-a.html"),
  keys,
  reads,
  headers: {
    bare: tool.uploadHeaders(options, "1-a.html", keys, ""),
    full: tool.uploadHeaders({ ...options, date: "2026-12-03" }, "1-a.html", keys, "yeo-ux"),
  },
}));
"""


def probe():
    completed = subprocess.run(
        ["node", "--input-type=module", "-e", PROBE, SCRIPT.as_uri()],
        capture_output=True,
        check=True,
        text=True,
    )
    return json.loads(completed.stdout)


class YeoshareTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.result = probe()

    def test_every_hub_section_has_a_flag(self):
        parse = self.result["parse"]
        self.assertEqual(self.result["sections"], ["explorations", "reports", "wireframes"])
        self.assertEqual(parse["plain"]["options"]["section"], "explorations")
        self.assertEqual(parse["exploration"]["options"]["section"], "explorations")
        self.assertEqual(parse["report"]["options"]["section"], "reports")
        self.assertEqual(parse["wireframe"]["options"]["section"], "wireframes")

    def test_reads_metadata_flags(self):
        options = self.result["parse"]["wireframe"]["options"]
        self.assertEqual(options["project"], "yeo-ux")
        self.assertEqual(options["title"], "Nav")
        self.assertEqual(options["date"], "2026-12-03")
        self.assertEqual(options["file"], "a.html")
        deletion = self.result["parse"]["deletion"]["options"]
        self.assertTrue(deletion["delete"])
        self.assertEqual(deletion["file"], "https://yeoux.net/wireframes/x.html")

    def test_rejects_bad_arguments_with_a_reason(self):
        parse = self.result["parse"]
        self.assertEqual(parse["help"], {"help": True})
        self.assertIn("choose one of", parse["clash"]["error"])
        self.assertIn("--date must look like", parse["badDate"]["error"])
        self.assertIn("--project must be", parse["badProject"]["error"])
        self.assertEqual(parse["noValue"]["error"], "--title needs a value")
        self.assertEqual(parse["unknown"]["error"], "unknown option --draft")
        self.assertEqual(parse["twoFiles"]["error"], "give one file")
        self.assertEqual(parse["noFile"]["error"], "give a file")

    def test_slugs_match_the_retired_yeoux_site_script(self):
        self.assertEqual(
            self.result["slugs"],
            [
                "bc8c81ed-Plan-v2-final.html",
                "47017988-report.html",
                "80abad31-.md",
                "19750d51-noext",
                "4df2e298-a.verylongext",
            ],
        )

    def test_delete_accepts_every_section_url_and_nothing_else(self):
        deletes = self.result["deletes"]
        self.assertEqual(deletes["wireframe"]["value"], "https://yeoux.net/wireframes/5d2a8c41-nav.html")
        self.assertEqual(deletes["report"]["value"], "https://yeoux.net/reports/1-a.html")
        self.assertEqual(deletes["exploration"]["value"], "https://yeoux.net/explorations/1-a.html")
        self.assertRegex(deletes["file"]["value"], r"^https://yeoux\.net/wireframes/[0-9a-f]{8}-draft\.html$")
        for name in ["otherHost", "otherSection", "nested", "dots", "credentials"]:
            self.assertIn("<explorations|reports|wireframes>", deletes[name]["error"], name)

    def test_content_types_and_urls(self):
        self.assertEqual(self.result["types"], ["text/html; charset=utf-8", "image/png", None])
        self.assertEqual(self.result["url"], "https://yeoux.net/wireframes/1-a.html")

    def test_keys_come_from_yeo_key(self):
        self.assertEqual(
            self.result["reads"],
            [
                ["Yeoux Site Share", "SHARE_TOKEN"],
                ["Yeoux Site Access Gates", "CF_ACCESS_CLIENT_ID", "CF_ACCESS_CLIENT_SECRET"],
            ],
        )
        self.assertEqual(
            self.result["keys"],
            {
                "SHARE_TOKEN": "share-token",
                "CF_ACCESS_CLIENT_ID": "id.access",
                "CF_ACCESS_CLIENT_SECRET": "se=cret",
            },
        )

    def test_upload_headers_carry_only_given_metadata(self):
        bare = self.result["headers"]["bare"]
        full = self.result["headers"]["full"]
        self.assertEqual(bare["Authorization"], "Bearer share-token")
        self.assertEqual(bare["Content-Type"], "text/html; charset=utf-8")
        self.assertEqual(bare["X-Title"], "Checkout")
        self.assertNotIn("X-Project", bare)
        self.assertNotIn("X-Date", bare)
        self.assertEqual(full["X-Project"], "yeo-ux")
        self.assertEqual(full["X-Date"], "2026-12-03")

    def test_help_names_the_hub_rule(self):
        text = self.result["help"]
        for needle in ["--wireframe", "quick HTML drafts", "Hypertask", "crolab.org", "Never upload secrets"]:
            self.assertIn(needle, text)

    def test_cli_prints_help_and_refuses_no_file_without_network(self):
        shown = subprocess.run([str(SCRIPT), "--help"], capture_output=True, text=True)
        self.assertEqual(shown.returncode, 0)
        self.assertIn("Usage: yeoshare", shown.stdout)
        refused = subprocess.run([str(SCRIPT)], capture_output=True, text=True)
        self.assertEqual(refused.returncode, 2)
        self.assertIn("yeoshare: give a file", refused.stderr)


if __name__ == "__main__":
    unittest.main()

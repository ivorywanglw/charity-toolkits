"""Tests for data/ingest_guidance.py. Run: python3 -m unittest tests/ingest_test.py"""

import sys
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "data"))

import ingest_guidance as ingest  # noqa: E402

PAGE = "/guidance/example"


def split(body: str) -> dict[str, dict]:
    return {s["id"]: s for s in ingest.split_document("x", {"base_path": PAGE, "body": body})}


class Split(unittest.TestCase):
    def test_a_section_starts_at_each_heading_with_an_anchor(self):
        got = split('<p>Hello.</p><h2 id="a">One</h2><p>Text.</p><h3 id="b">Two</h3><p>More.</p><h4>No anchor</h4><p>Same.</p>')
        self.assertEqual(list(got), ["x#intro", "x#a", "x#b"])
        self.assertEqual(got["x#b"]["title"], "One › Two")
        self.assertEqual(got["x#b"]["text"], "More.\n**No anchor**\nSame.")
        self.assertEqual(got["x#b"]["url"], "https://www.gov.uk/guidance/example#b")

    def test_a_nested_item_keeps_its_parents_words(self):
        got = split('<h2 id="a">A</h2><p>If you:</p><ul><li>provide:<ul><li>housing</li><li>care</li></ul></li><li>employ staff</li></ul>')
        self.assertEqual(got["x#a"]["text"], "If you:\n- provide: housing\n- provide: care\n- employ staff")

    def test_a_table_row_names_its_columns(self):
        got = split('<h2 id="a">A</h2><table><thead><tr><th>Rule</th><th>Before</th><th>After</th></tr></thead>'
                    '<tbody><tr><td>Audit</td><td>£1</td><td>£2</td></tr></tbody></table>')
        self.assertEqual(got["x#a"]["text"], "- Audit. Before: £1. After: £2")
        self.assertEqual(got["x#a"]["tables"][0]["rows"], [["Audit", "£1", "£2"]])

    def test_a_line_that_is_only_a_link_moves_to_links(self):
        got = split('<h2 id="a">A</h2><p>You must act.</p><p><a href="/more">Read more about acting</a>.</p>')
        self.assertEqual(got["x#a"]["text"], "You must act.")
        self.assertEqual(got["x#a"]["links"], [{"text": "Read more about acting", "url": "https://www.gov.uk/more"}])

    def test_a_repeated_anchor_gets_its_own_id(self):
        self.assertEqual(list(split('<h2 id="a">A</h2><p>One.</p><h2 id="a">A</h2><p>Two.</p>')), ["x#a", "x#a-2"])


class Checks(unittest.TestCase):
    def test_a_kept_section_that_gov_uk_renamed_stops_the_build(self):
        sections = list(split('<h2 id="a">A</h2><p>One.</p>').values())
        with self.assertRaisesRegex(RuntimeError, "x#b"):
            ingest.keep_only({"key": "x", "keep": ["a", "b"]}, sections)

    def test_a_page_that_moved_or_was_withdrawn_stops_the_fetch(self):
        source = {"key": "x", "path": "guidance/example"}
        page = {"base_path": PAGE, "title": "T", "details": {"body": "<p>Hi</p>"}}
        self.assertEqual(ingest.trim(source, page)["title"], "T")
        for broken in ({"base_path": "/guidance/new"}, {"withdrawn_notice": {"explanation": "Old"}}, {"details": {}}):
            with self.assertRaises(RuntimeError):
                ingest.trim(source, page | broken)

    def test_a_reference_to_a_missing_section_is_found_but_not_a_section_of_an_act(self):
        sections = list(split('<h2 id="a">1. A</h2><p>See section 1 and section 3.2.1.</p><p>Under section 185, act.</p>').values())
        ingest.mark_dead_references(sections)
        self.assertEqual(sections[0]["dead_references"], ["3.2.1"])

    def test_a_note_is_flagged_when_gov_uk_changes_the_text(self):
        section = split('<h2 id="a">A</h2><p>New words.</p>')["x#a"]
        note = {"section": "x#a", "text_sha256": ingest.sha256("Old words."), "note": "Ours"}
        found = ingest.problems({"sources": [], "sections": [section]}, [note])
        self.assertEqual(found, ["note on x#a: GOV.UK changed the text. Read the note again"])

    def test_an_answer_must_still_be_on_the_page(self):
        section = split('<h2 id="a">A</h2><p>Keep records for 6 years.</p>')["x#a"]
        question = {"question": "Q", "answers": [{"section": "x#a", "quote": "7 years"}]}
        self.assertEqual(len(ingest.question_problems({"sections": [section]}, [question])), 1)

    def test_an_edit_without_a_new_date_is_called_undated(self):
        def corpus(text):
            return {"sources": [{"key": "x", "public_updated_at": "2020"}],
                    "sections": list(split(f'<h2 id="a">A</h2><p>{text}</p>').values())}
        self.assertEqual(ingest.changes(corpus("One."), corpus("Two.")), ["changed  x#a (undated)"])


if __name__ == "__main__":
    unittest.main()

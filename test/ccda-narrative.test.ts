import { expect, test } from "bun:test";
import { cleanXhtml } from "../src/mappers/ccda-to-fhir/narrative/xhtml.ts";

const cleaned = (narrative: string): string => cleanXhtml(narrative) ?? "";

test("a narrative keeps no event handler", () => {
  const div = cleaned(`<table onclick="alert(1)"><tbody><tr><td onmouseover="alert(2)" class="c">a</td></tr></tbody></table><img src="#i1" onload="alert(3)"/>`);
  expect(div).not.toMatch(/\son[a-z]+=/);
  expect(div).toContain("<td class='c'>");
});

test("an attribute value is escaped, so it cannot close its quotes and start another attribute", () => {
  expect(cleaned(`<span title="x' onmouseover='alert(1)">a</span>`)).toContain("<span title='x&apos; onmouseover=&apos;alert(1)'>");
});

test("a link or an image keeps only a web, mail or in-document address", () => {
  const div = cleaned(
    `<a href="javascript:alert(1)" name="n1">a</a><a href=" JaVa&#x09;Script:alert(2)">b</a><img src="data:text/html,x"/>` +
      `<a href="https://example.org/x">c</a><a href="mailto:a@example.org">d</a><a href="#p1">e</a><img src="#i1"/>`,
  );
  expect(div).not.toMatch(/javascript|data:/i);
  expect(div).toContain("<a name='n1'>");
  expect(div).toContain("href='https://example.org/x'");
  expect(div).toContain("href='mailto:a@example.org'");
  expect(div).toContain("href='#p1'");
  expect(div).toContain("src='#i1'");
});

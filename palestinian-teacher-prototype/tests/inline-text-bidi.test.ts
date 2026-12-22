import assert from "node:assert/strict";
import test from "node:test";
import { inlineText } from "../src/document-engine/inline-text.ts";

test("backtick code spans are isolated left-to-right without raw delimiters", () => {
  const html = inlineText('لديك المصفوفة `arrayOf("أ", "ب", "ج")`. حدّد فهرس العنصر.');
  assert.ok(html.includes('<code class="inline-code" dir="ltr">arrayOf(&quot;أ&quot;, &quot;ب&quot;, &quot;ج&quot;)</code>'));
  assert.ok(!html.includes("`"));
  assert.ok(html.startsWith("لديك المصفوفة "));
});

test("bare ranges keep their digit and operator order inside one LTR isolate", () => {
  const html = inlineText("اكتب القيم التي يمثلها المجال 0..20 step 5.");
  assert.equal(
    html,
    'اكتب القيم التي يمثلها المجال <bdi class="inline-ltr" dir="ltr">0..20 step 5</bdi>.',
  );
});

test("function calls with Arabic arguments stay one isolate even without backticks", () => {
  const html = inlineText('لديك المصفوفة arrayOf("أ", "ب", "ج"). حدّد فهرس العنصر «ب».');
  assert.ok(html.includes(
    '<bdi class="inline-ltr" dir="ltr">arrayOf(&quot;أ&quot;, &quot;ب&quot;, &quot;ج&quot;)</bdi>.',
  ));
});

test("boolean and arithmetic expressions keep neighbour operators grouped", () => {
  const bool = inlineText("حلّل الناتج في الحالتين: P && Q، وP || Q.");
  assert.ok(bool.includes('<bdi class="inline-ltr" dir="ltr">P &amp;&amp; Q</bdi>'));
  assert.ok(bool.includes('<bdi class="inline-ltr" dir="ltr">P || Q</bdi>'));
  const math = inlineText("احسب: 8 + 2 × 3.");
  assert.ok(math.includes('<bdi class="inline-ltr" dir="ltr">8 + 2 × 3</bdi>'));
});

test("inline text still escapes HTML and never trusts source markup", () => {
  const html = inlineText('<img src=x onerror="alert(1)"> & `a < b`');
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;"));
  assert.ok(html.includes("&amp;"));
  assert.ok(html.includes('<code class="inline-code" dir="ltr">a &lt; b</code>'));
});

test("plain Latin words stay as written so Arabic prose keeps its exact text", () => {
  assert.equal(inlineText("نفّذ المهام في IntelliJ IDEA واختبرها."), "نفّذ المهام في IntelliJ IDEA واختبرها.");
  assert.equal(inlineText("ما اسم الدالة التي يبدأ منها تنفيذ البرنامج في Kotlin؟"), "ما اسم الدالة التي يبدأ منها تنفيذ البرنامج في Kotlin؟");
});

test("unmatched bracket does not drag following Arabic prose into an LTR isolate", () => {
  const html = inlineText("اكتب println( ثم أضف الشرح.");
  assert.equal(html, "اكتب println( ثم أضف الشرح.");
  assert.ok(!html.includes("inline-ltr"));
});

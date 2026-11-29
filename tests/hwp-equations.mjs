import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
const context = vm.createContext({});
vm.runInContext(fs.readFileSync("chrome-extension/content/exporter/hwp-equations.js", "utf8"), context);
const convert = context.AIChatExporter.hwpEquations.fromLatex;
assert.equal(convert(String.raw`\frac{dy}{dt}`), "{d y} over {d t}");
assert.equal(convert(String.raw`e^{-bt/m}`), "e ^{- b t / m}");
assert.equal(convert(String.raw`\sqrt{x^2+1}`), "sqrt {x ^{2} + 1}");
assert.throws(() => convert(String.raw`\unknown{x}`), /지원하지 않는/);
assert.throws(() => convert(String.raw`\frac{x}`), /누락/);
assert.throws(() => convert("{x"), /닫히지/);
assert.equal(convert(String.raw`\frac mb`), "{m} over {b}");
assert.equal(convert(String.raw`\frac12gt^2`), "{1} over {2} g t ^{2}");
assert.equal(convert(String.raw`\vec F_{\rm drag}\propto v^2`), "vec {F} _{rm d r a g} propto v ^{2}");
assert.equal(convert(String.raw`\boxed{x+1}`), "{x + 1}");
assert.equal(convert(String.raw`\begin{pmatrix}a & b \\ c & d\end{pmatrix}`), "LEFT ( matrix {a & b # c & d} RIGHT )");
assert.equal(convert(String.raw`\begin{cases}x & x>0 \\ 0 & x=0\end{cases}`), "cases {x & x > 0 # 0 & x = 0}");
assert.equal(convert(String.raw`\begin{aligned}x &= 1 \\ y &= 2\end{aligned}`), "eqalign {x & = 1 # y & = 2}");
assert.equal(convert(String.raw`\mathbb{R}`), "bold {R}");
assert.equal(convert(String.raw`\binom{n}{k}`), "LEFT ( {n} atop {k} RIGHT )");
assert.equal(convert(String.raw`10\%x`), '1 0 "%" x');
assert.equal(convert("10%"), '1 0 "%"');
assert.equal(convert(String.raw`\text{10\%}`), 'rm "10%"');
const percentMath = JSDOM.fragment('<math><mn>10</mn><mo>%</mo></math>').firstChild;
assert.equal(context.AIChatExporter.hwpEquations.fromMathML(percentMath), '10 "%"');
const glyphs = 'ℝℤℕℂℚ°⟨⟩∣∗∀∃∄∅⊂⊃⊆⊇⊥∥ℏℓ∧∨¬↦';
for (const glyph of glyphs) {
  const math = JSDOM.fragment(`<math><mi>${glyph}</mi></math>`).firstChild;
  assert.equal(context.AIChatExporter.hwpEquations.convert(math, 'mathml').script, `"${glyph}"`);
}
const additionalEquations = [
  [String.raw`x \not= y \not\in A`, 'x != y notin A'],
  [String.raw`\Bigl\langle \psi | \phi \Bigr\rangle`, '"⟨" psi | phi "⟩"'],
  [String.raw`A\xrightarrow[g]{f}B\xleftarrow{}C`, 'A pile {f # rarrow # g} B larrow C'],
  [String.raw`\overset{a}{X} \underset{n\to\infty}{\lim} \stackrel{def}{=}`, '{a} atop {X} {lim} atop {n rarrow inf} {d e f} atop {=}'],
  [String.raw`\widehat{x} \widetilde{xy} \overrightarrow{AB} \overleftarrow{AB}`, 'hat {x} tilde {x y} vec {A B} {larrow} atop {A B}'],
  [String.raw`\begin{array}{cc} a & b \\[4pt] c & d \end{array}`, 'matrix {a & b # c & d}'],
  [String.raw`\begin{pmatrix}a & b \\[4pt] c & d\end{pmatrix}`, 'LEFT ( matrix {a & b # c & d} RIGHT )'],
  [String.raw`f^{*}(x) ~ x \mapsto y \hookrightarrow z`, 'f ^{*} ( x ) ~ x "↦" y "↪" z'],
  [String.raw`\forall x\in ℝ`, '"∀" x in "ℝ"']
];
for (const [latex, expected] of additionalEquations) assert.equal(convert(latex), expected);
assert.throws(() => convert(String.raw`\begin{pmatrix}a \end{bmatrix}`), /일치하지/);
const expressions = [
  String.raw`F=ma`,
  String.raw`\frac{dy}{dt}=\left(v_0\sin\theta+\frac{mg}{b}\right)e^{-bt/m}-\frac{mg}{b}`,
  String.raw`y(t)=\int\left[\left(v_0\sin\theta+\frac{mg}{b}\right)e^{-bt/m}-\frac{mg}{b}\right]dt`,
  String.raw`\int e^{-bt/m}dt=-\frac{m}{b}e^{-bt/m}+C`,
  String.raw`\int_0^t v(s)\,ds`,
  String.raw`x=\frac{-b\pm\sqrt{b^2-4ac}}{2a}`,
  String.raw`\begin{pmatrix}a & b \\ c & d\end{pmatrix}`,
  String.raw`\begin{cases}x & x>0 \\ 0 & x=0\end{cases}`,
  String.raw`\begin{aligned}x &= 1 \\ y &= 2\end{aligned}`,
  String.raw`\mathbb{R}`, String.raw`\binom{n}{k}`,
  String.raw`10\%x`, String.raw`\text{10\%}`, ...additionalEquations.map(([latex]) => latex)
];
const equations = expressions.map((source, index) => ({ marker: `AICEEQTESTN${index}END`, script: convert(source), fontSize: 11, display: index > 0 }));
const payload = {
  schemaVersion: 2, title: "편집 가능한 수식 검증", source: "synthetic-fixture", privacy: "local-only", format: "HWPX", equations,
  html: '<!doctype html><html><head><meta charset="utf-8"></head><body><h1>편집 가능한 한글 수식</h1>' + equations.map((eq, index) => `<p>검증 ${index + 1}: ${eq.marker}</p><p>수식 아래 문단입니다. 겹치지 않아야 합니다.</p>`).join("") + '</body></html>'
};
fs.mkdirSync("tmp/equations", { recursive: true });
fs.writeFileSync("tmp/equations/fixture.json", JSON.stringify(payload, null, 2));
console.log(`PASS: LaTeX conversion, malformed/unsupported input rejection; ${equations.length} equation fixture written.`);

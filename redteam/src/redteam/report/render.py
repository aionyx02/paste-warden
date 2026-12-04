"""Write ``report.json``, the Markdown reports and the SVG charts (§5.4).

The report is rendered once per language in ``LANGS``: ``report.md``
(English) and ``report.zh-TW.md`` (Taiwan Traditional Chinese). Only the
prose comes from the string table; numbers, version labels, commit hashes,
technique ids and other data values are the same in every language.

Each chart is written per language and theme: ``<name>.svg`` (light) and
``<name>-dark.svg``, plus ``<name>-zh-tw.svg`` and ``<name>-zh-tw-dark.svg``
for zh-TW. Backgrounds are transparent; text and grid use the theme's inks,
so the docs site can pick the file that matches the reader's color scheme.
The zh-TW Markdown links its own charts with the same bare ``name.svg``
form, which the docs sync turns into a light and a dark ``<img>``.
"""

from __future__ import annotations

from pathlib import Path

import matplotlib

matplotlib.use('Agg')

import matplotlib.pyplot as plt  # noqa: E402
from matplotlib import font_manager  # noqa: E402

from .models import Report  # noqa: E402

THEMES = {
    'light': {
        'text': '#191919',
        'muted': '#666666',
        'grid': '#e3e3e3',
        'series': ('#257de0', '#f47230', '#00b894'),
    },
    'dark': {
        'text': '#efefef',
        'muted': '#9c9c9c',
        'grid': '#3a3a3a',
        'series': ('#338ced', '#e76624', '#00a888'),
    },
}
CHARTS = ('detection-fp', 'rounds', 'techniques')
# `redteam report` writes to REPORTS_DIR / <date> (§5.4).
REPORTS_DIR = Path(__file__).resolve().parents[3] / 'reports'
# Fonts tried in order for zh-TW chart text; glyphs a font lacks fall back
# to the next one (matplotlib >= 3.6). Only installed ones are used.
CJK_FONTS = (
    'Noto Sans TC',
    'Noto Sans CJK TC',
    'PingFang TC',
    'Heiti TC',
    'Microsoft JhengHei',
)

# Per-language strings. `md` and `chart_suffix` name the output files; the
# rest is prose. Every language has the same keys.
LANGS: dict[str, dict] = {
    'en': {
        'md': 'report.md',
        'chart_suffix': '',
        'title': '# PasteWarden red-team report',
        'generated': 'Generated {at}. Versions: ',
        'version_rev': '{v} (`{rev}`)',
        'list_sep': ', ',
        'end': '.',
        'h_detection': '## 1. Detection rate (syntax-valid malicious variants)',
        't_detection': (
            'Version',
            'Split',
            'Valid',
            'Quarantine',
            'Warn',
            'Allow',
            'Detection',
            '≥ warn',
        ),
        'h_fp': '## 2. False-positive rate (benign)',
        't_fp': ('Version', 'Dataset', 'N', 'Warn', 'Quarantine', 'FP rate'),
        'h_attack': (
            '## 3. Attacker success rate (new train variants per round)'
        ),
        't_attack': (
            'Round',
            'Version',
            'Generator',
            'Valid',
            'Not blocked',
            'Allowed',
            'Success',
            'G1 equivalent',
            'G1 unconfirmed',
        ),
        'h_patch': '## 4. Patch cost (blue-team PRs)',
        'p_patch': (
            'Heldout p99 here counts only inputs of at most 1 KiB, the'
            ' phase-1 budget (1 KB in 1 ms); the latency table below covers'
            ' every heldout item.'
        ),
        't_patch': (
            'Round',
            'PR',
            'Rule lines',
            'Cases added',
            'Heldout p99',
            'Budget ok',
            'Minutes',
            'Turns',
            'Model',
        ),
        'yes': 'yes',
        'no': '**no**',
        'h_latency': '## Latency (heldout)',
        'p_latency': (
            'All heldout items, including the padded and multi-layer ones'
            ' that are far larger than 1 KiB.'
        ),
        't_latency': ('Version', 'N', 'p50', 'p99', 'max'),
        'h_validity': '## Syntax validity',
        't_validity': ('Generator', 'Total', 'Valid', 'Rate', 'Statuses'),
        'h_generation': '## Generation',
        't_generation': (
            'Round',
            'Generator',
            'Model',
            'Requested',
            'Produced',
            'Refused',
            'Invalid output',
        ),
        'h_techniques': '## Detection per technique ({v})',
        'p_techniques': (
            '`*` marks normalization probes (zero-width, homoglyph,'
            ' full-width): not runnable as written, kept to test'
            ' normalization.'
        ),
        't_techniques': ('Technique', 'N', 'Quarantine', '≥ warn'),
        'h_notes': '## Notes',
        'alt_detection_fp': 'Detection and false positives',
        'alt_rounds': 'Attacker success per round',
        'alt_techniques': 'Detection per technique',
        # Charts.
        'c_heldout_detection': 'heldout detection',
        'c_heldout_warn': 'heldout ≥ warn',
        'c_false_positives': 'false positives',
        'c_percent': 'percent',
        'c_detection_fp_title': (
            'Detection rate and false-positive rate by version'
        ),
        'c_round': 'round {r}',
        'c_not_blocked': 'not blocked (%)',
        'c_rounds_title': 'Attacker success rate per round (train)',
        'c_quarantined': 'quarantined (%)',
        'c_techniques_title': (
            'Detection rate per technique ({v}; * = normalization probe)'
        ),
    },
    'zh-TW': {
        'md': 'report.zh-TW.md',
        'chart_suffix': '-zh-tw',
        'title': '# PasteWarden 紅藍隊報表',
        'generated': '產生時間：{at}。版本：',
        'version_rev': '{v}（`{rev}`）',
        'list_sep': '、',
        'end': '。',
        'h_detection': '## 1. 偵測率（語法有效的惡意變體）',
        't_detection': (
            '版本',
            '分組',
            '有效',
            '隔離',
            '警告',
            '放行',
            '偵測率',
            '≥ 警告',
        ),
        'h_fp': '## 2. 誤報率（良性樣本）',
        't_fp': ('版本', '資料集', '樣本數', '警告', '隔離', '誤報率'),
        'h_attack': '## 3. 攻擊成功率（每輪新產生的訓練集變體）',
        't_attack': (
            '輪次',
            '版本',
            '產生器',
            '有效',
            '未被隔離',
            '放行',
            '攻擊成功率',
            'G1 確認等價',
            'G1 未確認',
        ),
        'h_patch': '## 4. 修補成本（藍隊 PR）',
        'p_patch': (
            '這裡的保留集 p99 只計入 1 KiB 以內的輸入，也就是 Phase 1 的'
            '效能預算（1 KB 在 1 ms 內）；下方的延遲表涵蓋全部保留集樣本。'
        ),
        't_patch': (
            '輪次',
            'PR',
            '規則異動行數',
            '新增語料',
            '保留集 p99',
            '符合預算',
            '分鐘',
            '回合數',
            '模型',
        ),
        'yes': '是',
        'no': '**否**',
        'h_latency': '## 延遲（保留集）',
        'p_latency': (
            '涵蓋全部保留集樣本，包括加了填充或多層包裝、'
            '遠大於 1 KiB 的樣本。'
        ),
        't_latency': ('版本', '樣本數', 'p50', 'p99', '最大值'),
        'h_validity': '## 語法有效率',
        't_validity': ('產生器', '總數', '有效', '有效率', '各狀態數量'),
        'h_generation': '## 變體產生',
        't_generation': (
            '輪次',
            '產生器',
            '模型',
            '要求數',
            '產出數',
            '拒絕',
            '輸出無效',
        ),
        'h_techniques': '## 各手法的偵測率（{v}）',
        'p_techniques': (
            '`*` 表示正規化探針（零寬字元、同形字、全形字）：'
            '照原樣無法執行，留著用來測試正規化。'
        ),
        't_techniques': ('手法', '樣本數', '隔離', '≥ 警告'),
        'h_notes': '## 備註',
        'alt_detection_fp': '偵測率與誤報率',
        'alt_rounds': '各輪攻擊成功率',
        'alt_techniques': '各手法的偵測率',
        # Charts.
        'c_heldout_detection': '保留集偵測率',
        'c_heldout_warn': '保留集 ≥ 警告',
        'c_false_positives': '誤報率',
        'c_percent': '百分比',
        'c_detection_fp_title': '各版本的偵測率與誤報率',
        'c_round': '第 {r} 輪',
        'c_not_blocked': '未被隔離（%）',
        'c_rounds_title': '各輪攻擊成功率（訓練集）',
        'c_quarantined': '隔離（%）',
        'c_techniques_title': '各手法的偵測率（{v}；* = 正規化探針）',
    },
}


def _pct(x: float | None) -> str:
    return '–' if x is None else f'{x * 100:.1f}%'


def _table(headers: tuple[str, ...], align: str) -> list[str]:
    """Header and separator rows; ``align`` has one char per column,
    ``l`` (left) or ``r`` (right)."""
    sep = ''.join({'l': '|---', 'r': '|---:'}[a] for a in align) + '|'
    return ['| ' + ' | '.join(headers) + ' |', sep]


def _style(ax, theme: dict, ylabel: str | None = None) -> None:
    ax.set_facecolor('none')
    for side in ('top', 'right'):
        ax.spines[side].set_visible(False)
    for side in ('left', 'bottom'):
        ax.spines[side].set_color(theme['muted'])
    ax.tick_params(colors=theme['muted'], labelcolor=theme['text'])
    ax.grid(axis='y', color=theme['grid'], linewidth=0.8)
    ax.set_axisbelow(True)
    if ylabel:
        ax.set_ylabel(ylabel, color=theme['muted'])


def _legend(ax, theme: dict) -> None:
    leg = ax.legend(frameon=False, loc='best')
    for t in leg.get_texts():
        t.set_color(theme['text'])


def _save(fig, path: Path) -> None:
    fig.patch.set_alpha(0)
    fig.savefig(path, format='svg', transparent=True, bbox_inches='tight')
    plt.close(fig)


def _title(ax, text: str, theme: dict) -> None:
    ax.set_title(text, color=theme['text'], loc='left', fontsize=11)


def chart_detection_fp(
    report: Report, theme: dict, path: Path, s: dict = LANGS['en']
) -> None:
    versions = list(report.versions)
    x = list(range(len(versions)))
    det = {d.version: d for d in report.detection if d.split == 'heldout'}
    fp = {f.version: f for f in report.false_positives if f.dataset == 'all'}
    lines = [
        (
            s['c_heldout_detection'],
            [det.get(v) and det[v].detection_rate for v in versions],
        ),
        (
            s['c_heldout_warn'],
            [det.get(v) and det[v].at_least_warn_rate for v in versions],
        ),
        (
            s['c_false_positives'],
            [fp.get(v) and fp[v].fp_rate for v in versions],
        ),
    ]
    fig, ax = plt.subplots(figsize=(6.4, 3.6))
    for (label, ys), color in zip(lines, theme['series'], strict=True):
        pts = [
            (xi, y * 100) for xi, y in zip(x, ys, strict=True) if y is not None
        ]
        if not pts:
            continue
        ax.plot(
            [p[0] for p in pts],
            [p[1] for p in pts],
            marker='o',
            markersize=6,
            linewidth=2,
            color=color,
            label=label,
        )
        last = pts[-1]
        ax.annotate(
            f'{last[1]:.1f}%',
            last,
            textcoords='offset points',
            xytext=(6, 0),
            va='center',
            color=theme['text'],
            fontsize=9,
        )
    ax.set_xticks(x, versions)
    ax.set_ylim(0, 105)
    _style(ax, theme, s['c_percent'])
    _title(ax, s['c_detection_fp_title'], theme)
    _legend(ax, theme)
    _save(fig, path)


def chart_rounds(
    report: Report, theme: dict, path: Path, s: dict = LANGS['en']
) -> None:
    rounds = sorted({a.round for a in report.attack_success})
    gens = ('g0', 'g1')
    width = 0.38
    fig, ax = plt.subplots(figsize=(6.4, 3.6))
    for k, (gen, color) in enumerate(zip(gens, theme['series'], strict=False)):
        rows = {a.round: a for a in report.attack_success if a.generator == gen}
        xs = [r + (k - 0.5) * width for r in rounds if r in rows]
        ys = [(rows[r].success_rate or 0) * 100 for r in rounds if r in rows]
        if not xs:
            continue
        bars = ax.bar(
            xs, ys, width=width - 0.04, color=color, label=gen.upper()
        )
        ax.bar_label(
            bars, fmt='%.1f%%', color=theme['text'], fontsize=9, padding=2
        )
    ax.set_xticks(rounds, [s['c_round'].format(r=r) for r in rounds])
    ax.set_ylim(0, 105)
    _style(ax, theme, s['c_not_blocked'])
    _title(ax, s['c_rounds_title'], theme)
    if rounds:
        _legend(ax, theme)
    _save(fig, path)


def chart_techniques(
    report: Report, theme: dict, path: Path, s: dict = LANGS['en']
) -> None:
    latest = report.versions[-1] if report.versions else None
    rows = [t for t in report.techniques if t.version == latest]
    rows.sort(key=lambda t: (t.detection_rate or 0))
    height = max(2.4, 0.28 * len(rows) + 1)
    fig, ax = plt.subplots(figsize=(6.4, height))
    labels = [t.technique + ('' if t.semantic else ' *') for t in rows]
    vals = [(t.detection_rate or 0) * 100 for t in rows]
    bars = ax.barh(labels, vals, color=theme['series'][0], height=0.7)
    ax.bar_label(bars, fmt='%.0f%%', color=theme['text'], fontsize=8, padding=2)
    ax.set_xlim(0, 110)
    _style(ax, theme)
    ax.grid(axis='y', visible=False)
    ax.grid(axis='x', color=theme['grid'], linewidth=0.8)
    ax.set_xlabel(s['c_quarantined'], color=theme['muted'])
    _title(ax, s['c_techniques_title'].format(v=latest or '-'), theme)
    _save(fig, path)


def _rc(lang: str) -> dict:
    rc = {'svg.hashsalt': 'paste-warden'}
    if lang != 'en':
        # Without a CJK font (e.g. on CI) the glyphs fall back to DejaVu
        # Sans, which draws boxes; the committed charts are rendered on a
        # machine that has one.
        installed = {f.name for f in font_manager.fontManager.ttflist}
        fonts = [f for f in CJK_FONTS if f in installed]
        rc['font.sans-serif'] = [*fonts, 'DejaVu Sans']
    return rc


def write_charts(report: Report, out_dir: Path) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    paths = []
    for lang, s in LANGS.items():
        for name, fn in zip(
            CHARTS,
            (chart_detection_fp, chart_rounds, chart_techniques),
            strict=True,
        ):
            for mode, theme in THEMES.items():
                dark = '' if mode == 'light' else '-dark'
                path = out_dir / f'{name}{s["chart_suffix"]}{dark}.svg'
                with plt.rc_context(_rc(lang)):
                    fn(report, theme, path, s)
                paths.append(path)
    return paths


def render_markdown(report: Report, lang: str = 'en') -> str:
    s = LANGS[lang]
    out = [
        s['title'],
        '',
        s['generated'].format(at=report.generated_at)
        + s['list_sep'].join(
            s['version_rev'].format(v=v, rev=report.rules_revs[v][:12])
            for v in report.versions
        )
        + s['end'],
        '',
        s['h_detection'],
        '',
        *_table(s['t_detection'], 'llrrrrrr'),
    ]
    for d in report.detection:
        if d.valid == 0:
            # e.g. the train split of a version: only heldout is scored.
            continue
        out.append(
            f'| {d.version} | {d.split} | {d.valid} | {d.blocked} | '
            f'{d.downgraded} | {d.bypassed} | {_pct(d.detection_rate)} | '
            f'{_pct(d.at_least_warn_rate)} |'
        )
    out += ['', s['h_fp'], '', *_table(s['t_fp'], 'llrrrr')]
    for f in report.false_positives:
        out.append(
            f'| {f.version} | {f.dataset} | {f.n} | {f.warn} | '
            f'{f.quarantine} | {_pct(f.fp_rate)} |'
        )
    out += ['', s['h_attack'], '', *_table(s['t_attack'], 'rllrrrrrr')]
    label_of = {rev: label for label, rev in report.rules_revs.items()}
    for a in report.attack_success:
        if a.version in report.rules_revs:
            version = a.version  # already a label
        else:
            version = label_of.get(a.version) or f'`{a.version[:12]}`'
        out.append(
            f'| {a.round} | {version} | {a.generator} | {a.valid} | '
            f'{a.not_blocked} | {a.allowed} | {_pct(a.success_rate)} | '
            f'{a.confirmed_equivalent} | {a.unconfirmed} |'
        )
    out += [
        '',
        s['h_patch'],
        '',
        s['p_patch'],
        '',
        *_table(s['t_patch'], 'rlrrrlrrl'),
    ]
    for p in report.patch_cost:
        p99 = '–' if p.heldout_p99_us is None else f'{p.heldout_p99_us} µs'
        ok = {None: '–', True: s['yes'], False: s['no']}[p.within_budget]
        out.append(
            f'| {p.round} | {p.pr or "–"} | {p.rules_lines_changed} | '
            f'{p.corpus_cases_added} | {p99} | {ok} | '
            f'{p.blue_minutes if p.blue_minutes is not None else "–"} | '
            f'{p.blue_turns if p.blue_turns is not None else "–"} | '
            f'{p.model or "–"} |'
        )
    out += [
        '',
        s['h_latency'],
        '',
        s['p_latency'],
        '',
        *_table(s['t_latency'], 'lrrrr'),
    ]
    for lat in report.latency:
        out.append(
            f'| {lat.version} | {lat.n} | {lat.p50_us} µs | {lat.p99_us} µs | '
            f'{lat.max_us} µs |'
        )
    out += ['', s['h_validity'], '', *_table(s['t_validity'], 'lrrrl')]
    for v in report.validity:
        statuses = ', '.join(f'{k}: {n}' for k, n in v.statuses.items())
        out.append(
            f'| {v.generator} | {v.total} | {v.valid} | '
            f'{_pct(v.valid_rate)} | {statuses} |'
        )
    if report.generation:
        out += [
            '',
            s['h_generation'],
            '',
            *_table(s['t_generation'], 'rllrrrr'),
        ]
        for g in report.generation:
            out.append(
                f'| {g.round} | {g.generator} | {g.model or "–"} | '
                f'{g.requested} | {g.produced} | {g.refused} '
                f'({_pct(g.refusal_rate)}) | {g.invalid_output} '
                f'({_pct(g.invalid_output_rate)}) |'
            )
    latest = report.versions[-1] if report.versions else None
    out += [
        '',
        s['h_techniques'].format(v=latest or '–'),
        '',
        s['p_techniques'],
        '',
        *_table(s['t_techniques'], 'lrrr'),
    ]
    for t in report.techniques:
        if t.version != latest:
            continue
        star = '' if t.semantic else ' *'
        out.append(
            f'| `{t.technique}`{star} | {t.n} | {_pct(t.detection_rate)} | '
            f'{_pct(t.at_least_warn_rate)} |'
        )
    if report.notes:
        out += ['', s['h_notes'], ''] + [f'- {n}' for n in report.notes]
    cs = s['chart_suffix']
    out += [
        '',
        f'![{s["alt_detection_fp"]}](detection-fp{cs}.svg)',
        f'![{s["alt_rounds"]}](rounds{cs}.svg)',
        f'![{s["alt_techniques"]}](techniques{cs}.svg)',
        '',
    ]
    return '\n'.join(out)


def write_report(report: Report, out_dir: Path) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / 'report.json'
    json_path.write_text(
        report.model_dump_json(indent=2) + '\n', encoding='utf-8'
    )
    md_paths = []
    for lang, s in LANGS.items():
        md_path = out_dir / s['md']
        md_path.write_text(render_markdown(report, lang), encoding='utf-8')
        md_paths.append(md_path)
    return [json_path, *md_paths, *write_charts(report, out_dir)]

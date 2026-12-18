/* global document */
import { EditorState } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  ViewPlugin,
  Decoration,
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  undo,
  redo,
  undoDepth,
  redoDepth,
} from '@codemirror/commands';
import { setDiagnostics } from '@codemirror/lint';
import { autocompletion, completionKeymap } from '@codemirror/autocomplete';
import { searchKeymap, openSearchPanel, search } from '@codemirror/search';

function colors(view, problems) {
  const marks = [];
  for (const { from, to } of view.visibleRanges) {
    for (let p = from; p <= to; ) {
      const line = view.state.doc.lineAt(p),
        raw = line.text;
      const issue = problems.get(line.number - 1);
      if (issue)
        marks.push(
          Decoration.line({ class: 'sw-line-' + issue.severity }).range(
            line.from,
          ),
        );
      if (raw.trim().startsWith('#'))
        marks.push(
          Decoration.mark({ class: 'sw-comment' }).range(line.from, line.to),
        );
      else {
        let pos = line.from;
        raw.split(',').forEach((v, i) => {
          if (v && i !== 1)
            marks.push(
              Decoration.mark({
                class:
                  ['sw-match', '', 'sw-target', 'sw-option'][i] ?? 'sw-option',
              }).range(pos, pos + v.length),
            );
          pos += v.length + 1;
        });
      }
      p = line.to + 1;
    }
  }
  return Decoration.set(marks, true);
}

export function mountCode(
  parent,
  text,
  { complete, change, matchers, pasteRules },
) {
  let problems = new Map();
  const syntax = ViewPlugin.fromClass(
    class {
      constructor(view) {
        this.decorations = colors(view, problems);
      }
      update(u) {
        if (
          u.docChanged ||
          u.viewportChanged ||
          u.transactions.some((t) => t.effects.length)
        )
          this.decorations = colors(u.view, problems);
      }
    },
    { decorations: (v) => v.decorations },
  );
  const view = new EditorView({
    parent,
    doc: text,
    extensions: [
      EditorView.cspNonce.of(
        document.querySelector('meta[name="editor-style"]').content,
      ),
      EditorView.contentAttributes.of({
        'aria-label': '规则文本',
        spellcheck: 'false',
        autocapitalize: 'off',
      }),
      EditorState.phrases.of({
        Find: '查找',
        Replace: '替换',
        next: '下一个',
        previous: '上一个',
        all: '全部',
        'match case': '区分大小写',
        regexp: '正则表达式',
        'by word': '全词匹配',
        replace: '替换',
        'replace all': '全部替换',
        close: '关闭',
      }),
      EditorView.domEventHandlers({
        paste(event) {
          const text = event.clipboardData?.getData('text/plain');
          if (
            !text ||
            !/^(?:\s*-\s+|\s*(?:rules|payload|proxies|proxy-groups)\s*:|\s*[[{])/mu.test(
              text,
            )
          )
            return false;
          event.preventDefault();
          pasteRules(text);
          return true;
        },
      }),
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightActiveLine(),
      history(),
      search({ top: true }),
      syntax,
      autocompletion({
        override: [
          (ctx) => {
            const line = ctx.state.doc.lineAt(ctx.pos);
            const parts = line.text.slice(0, ctx.pos - line.from).split(',');
            const options =
              parts.length === 1
                ? matchers
                : parts.length === 3
                  ? complete
                  : parts.length === 4
                    ? ['no-resolve']
                    : [];
            if (
              !options.length ||
              (!ctx.explicit && !parts.at(-1) && parts.length === 1)
            )
              return null;
            return {
              from: ctx.pos - parts.at(-1).trimStart().length,
              options: options.map((label) => ({ label })),
            };
          },
        ],
      }),
      keymap.of([
        ...completionKeymap,
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
      ]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) change(u.state.doc.toString());
      }),
    ],
  });
  return {
    diagnose(issues) {
      problems = new Map(issues.map((x) => [x.i, x]));
      view.dispatch(
        setDiagnostics(
          view.state,
          issues.map(({ i, severity, message }) => {
            const { from, to } = view.state.doc.line(i + 1);
            return { from, to, severity, message };
          }),
        ),
      );
    },
    reveal(i) {
      const { from, to } = view.state.doc.line(i + 1);
      view.dispatch({
        selection: { anchor: from, head: to },
        effects: EditorView.scrollIntoView(from, { y: 'center' }),
      });
      view.focus();
    },
    line: () =>
      view.state.doc.lineAt(view.state.selection.main.head).number - 1,
    search: () => openSearchPanel(view),
    insertRules(text, replace) {
      const { from, to } = view.state.selection.main;
      const { doc } = view.state;
      const prefix = from > doc.lineAt(from).from ? '\n' : '';
      const suffix = to < doc.lineAt(to).to ? '\n' : '';
      const insert = replace ? text : prefix + text + suffix;
      const start = replace ? 0 : from;
      view.dispatch({
        changes: { from: start, to: replace ? doc.length : to, insert },
        selection: { anchor: start + insert.length },
        userEvent: 'input.paste',
        scrollIntoView: true,
      });
      view.focus();
    },
    undo: () => undo(view),
    redo: () => redo(view),
    canUndo: () => undoDepth(view.state) > 0,
    canRedo: () => redoDepth(view.state) > 0,
    destroy: () => view.destroy(),
  };
}

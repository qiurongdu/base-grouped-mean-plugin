import { useEffect, useMemo, useRef, useState } from 'react';
import { bitable, FieldType } from '@lark-base-open/js-sdk';

interface FieldOption {
  id: string;
  name: string;
  type?: string;
}

interface MultiSelectProps {
  options: FieldOption[];
  selected: string[];
  onChange: (ids: string[]) => void;
  mode?: 'multi' | 'single';
  placeholder?: string;
}

interface ResultRow {
  [key: string]: string | number;
}

interface ResultSection {
  title: string;
  headers: string[];
  rows: ResultRow[];
}

interface DataRow {
  categories: string[];
  scores: Record<string, number>; // fieldId -> score value
  recordCount: number;
}

function normalizeScoreValue(value: any): number | null {
  if (value == null) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }
  if (typeof value === 'object') {
    if ('value' in value && typeof value.value === 'number') return value.value;
    if ('number' in value && typeof value.number === 'number') return value.number;
    if ('result' in value && typeof value.result === 'number') return value.result;
    if ('text' in value && typeof value.text === 'string') {
      const num = Number(value.text);
      return Number.isFinite(num) ? num : null;
    }
    if ('value' in value && typeof value.value === 'string') {
      const num = Number(value.value);
      return Number.isFinite(num) ? num : null;
    }
  }
  return null;
}

function formatCategoryValue(value: any): string {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(item => formatCategoryValue(item)).filter(Boolean).join(', ');
  }
  if (typeof value === 'object') {
    if ('name' in value && typeof value.name === 'string') return value.name;
    if ('text' in value && typeof value.text === 'string') return value.text;
    if ('value' in value && (typeof value.value === 'string' || typeof value.value === 'number')) return String(value.value);
    if ('label' in value && typeof value.label === 'string') return value.label;
    const parts = Object.values(value)
      .map(v => typeof v === 'string' || typeof v === 'number' ? String(v) : '')
      .filter(Boolean);
    return parts.join(', ');
  }
  return String(value);
}

function formatNumber(value: number | null | undefined) {
  return value == null || Number.isNaN(value) ? '0.00' : value.toFixed(2);
}

function MultiSelectDropdown({ options, selected, onChange, mode = 'multi', placeholder }: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const toggleOption = (id: string) => {
    if (mode === 'single') {
      onChange([id]);
      setOpen(false);
    } else {
      const next = selected.includes(id)
        ? selected.filter(s => s !== id)
        : [...selected, id];
      onChange(next);
    }
  };


  const selectedNames = selected
    .map(id => options.find(o => o.id === id)?.name || id)
    .join(', ');

  return (
    <div className="multiselect-container" ref={containerRef}>
      <button className="multiselect-button" onClick={() => setOpen(!open)}>
        {selectedNames || placeholder || '请选择'}
        <span className="dropdown-arrow">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="multiselect-menu">
          {options.map(opt => (
            <label key={opt.id} className="multiselect-item">
              <input
                type={mode === 'single' ? 'radio' : 'checkbox'}
                checked={selected.includes(opt.id)}
                onChange={() => toggleOption(opt.id)}
              />
              {opt.name}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function ResultTable({ title, rows, headers }: { title: string; rows: ResultRow[]; headers: string[] }) {
  return (
    <div className="result-section">
      <h3 className="section-title">{title}</h3>
      <div className="result-table-wrapper">
        <table className="result-table">
          <thead>
            <tr>
              {headers.map(h => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx} className={Object.keys(row).length === 0 ? 'empty-row' : ''}>
                {headers.map(h => (
                  <td key={h}>{row[h] ?? ''}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function App() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [allFields, setAllFields] = useState<FieldOption[]>([]);
  const [scoreFieldIds, setScoreFieldIds] = useState<string[]>([]);
  const [categoryFieldIds, setCategoryFieldIds] = useState<string[]>([]);
  const [resultSections, setResultSections] = useState<ResultSection[]>([]);
  const [computing, setComputing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function init() {
      try {
        const table = await bitable.base.getActiveTable();
        const allFieldMetas = await table.getFieldMetaList();
        const fieldOptions = allFieldMetas.map((field: any) => ({
          id: field.id,
          name: field.name,
          type: field.type
        }));
        setAllFields(fieldOptions);
      } catch (err) {
        console.error(err);
        setError('无法读取当前表格字段，请确认插件已在多维表格中打开并授权。');
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  const scoreFieldOptions = useMemo(() => {
    return allFields.filter(f => {
      const type = Number(f.type);
      return type === FieldType.Number || type === FieldType.Formula;
    });
  }, [allFields]);

  const categoryFieldOptions = useMemo(() => {
    return allFields.filter(f => {
      const type = Number(f.type);
      return [FieldType.Text, FieldType.SingleSelect, FieldType.MultiSelect].includes(type);
    });
  }, [allFields]);

  const summary = useMemo(() => {
    if (!scoreFieldIds.length) return '请先选择要统计的分数字段。';
    if (!categoryFieldIds.length) return '请先选择至少一个分类字段。';
    return '';
  }, [scoreFieldIds, categoryFieldIds]);

  const escapeHtml = (value: string) =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const buildTableOutput = (sections: ResultSection[]) => {
    const lines: string[] = [];
    sections.forEach((section, sectionIndex) => {
      lines.push(section.title);
      lines.push(section.headers.join('\t'));
      section.rows.forEach(row => {
        const values = section.headers.map(h => String(row[h] ?? ''));
        lines.push(values.join('\t'));
      });
      if (sectionIndex < sections.length - 1) {
        lines.push('');
      }
    });
    return lines.join('\n');
  };

  const buildHtmlTableOutput = (sections: ResultSection[]) => {
    const body = sections
      .map(section => {
        const headerCells = section.headers.map(h => `<th>${escapeHtml(h)}</th>`).join('');
        const rowCells = section.rows
          .map(row => {
            const cells = section.headers
              .map(h => `<td>${escapeHtml(String(row[h] ?? ''))}</td>`)
              .join('');
            return `<tr>${cells}</tr>`;
          })
          .join('');
        return `<div><div><strong>${escapeHtml(section.title)}</strong></div><table border="1" cellspacing="0" cellpadding="4"><thead><tr>${headerCells}</tr></thead><tbody>${rowCells}</tbody></table></div>`;
      })
      .join('<br/><br/>');
    return `<!DOCTYPE html><html><body>${body}</body></html>`;
  };

  const handleSubmit = async () => {
    if (summary) return;

    setComputing(true);
    setError(null);
    setResultSections([]);
    setCopied(false);

    try {
      const table = await bitable.base.getActiveTable();
      const activeView = await table.getActiveView();
      const scoreFields = await Promise.all(scoreFieldIds.map(id => table.getField(id)));
      const categoryFields = await Promise.all(categoryFieldIds.map(id => table.getField(id)));
      
      // 获取当前视图的记录ID（已应用筛选和排序）
      const response = await table.getRecordIdListByPage({
        viewId: activeView.id,
        pageSize: 200
      });
      const recordIds = response.recordIds;

      const dataRows: DataRow[] = [];
      for (const recordId of recordIds) {
        const categoryValues: string[] = [];
        for (const field of categoryFields) {
          const val = await field.getValue(recordId);
          categoryValues.push(formatCategoryValue(val));
        }

        const scores: Record<string, number> = {};
        let hasAnyScore = false;
        for (let i = 0; i < scoreFields.length; i++) {
          const field = scoreFields[i];
          const fieldId = scoreFieldIds[i];
          const val = await field.getValue(recordId);
          const num = normalizeScoreValue(val);
          if (num != null) {
            scores[fieldId] = num;
            hasAnyScore = true;
          }
        }

        if (!hasAnyScore) continue;
        dataRows.push({ categories: categoryValues, scores, recordCount: 1 });
      }

      if (!dataRows.length) {
        setError('当前表格没有可统计的记录，或所选字段没有有效数值。');
        return;
      }

      // Build headers and aggregate data by category and field
      const scoreFieldNames = scoreFieldIds.map(id => allFields.find(f => f.id === id)?.name || id);
      const baseHeaders = ['计算范围', '条数'];
      const scoreHeaders = scoreFieldNames.map(name => `${name}(分数)`);
      const allHeaders = [...baseHeaders, ...scoreHeaders];

      // Calculate totals
      const totalRecordCount = dataRows.length;
      const totalScores: Record<string, number> = {};
      scoreFieldIds.forEach(fieldId => {
        totalScores[fieldId] = dataRows.reduce((sum, r) => sum + (r.scores[fieldId] || 0), 0) / totalRecordCount;
      });

      const overallSection: ResultSection = {
        title: '计算范围',
        headers: allHeaders,
        rows: [{
          '计算范围': '整体',
          '条数': totalRecordCount,
          ...Object.fromEntries(scoreFieldIds.map((fieldId, i) => [`${scoreFieldNames[i]}(分数)`, formatNumber(totalScores[fieldId])]))
        }]
      };

      const level1Groups = new Map<string, DataRow[]>();
      dataRows.forEach(row => {
        const key = row.categories[0] || '(空值)';
        if (!level1Groups.has(key)) level1Groups.set(key, []);
        level1Groups.get(key)!.push(row);
      });
      const level1Section: ResultSection = {
        title: '计算范围（按照一级分类）',
        headers: allHeaders,
        rows: Array.from(level1Groups.entries()).map(([key, group]) => {
          const groupCount = group.length;
          const row: ResultRow = {
            '计算范围': key,
            '条数': groupCount
          };
          scoreFieldIds.forEach((fieldId, i) => {
            const avg = group.reduce((sum, r) => sum + (r.scores[fieldId] || 0), 0) / groupCount;
            row[`${scoreFieldNames[i]}(分数)`] = formatNumber(avg);
          });
          return row;
        })
      };

      const sections: ResultSection[] = [overallSection, level1Section];
      if (categoryFieldIds.length >= 2) {
        const level2Groups = new Map<string, DataRow[]>();
        dataRows.forEach(row => {
          const key1 = row.categories[0] || '(空值)';
          const key2 = row.categories[1] || '(空值)';
          const compositeKey = `${key1}||${key2}`;
          if (!level2Groups.has(compositeKey)) level2Groups.set(compositeKey, []);
          level2Groups.get(compositeKey)!.push(row);
        });
        const level2Section: ResultSection = {
          title: '计算范围（按照一级分类） / 计算范围（按照二级分类）',
          headers: ['计算范围（按照一级分类）', '计算范围（按照二级分类）', '条数', ...scoreHeaders],
          rows: Array.from(level2Groups.entries())
            .sort(([keyA], [keyB]) => {
              const [a1, a2] = keyA.split('||');
              const [b1, b2] = keyB.split('||');
              const first = a1.localeCompare(b1, undefined, { sensitivity: 'base' });
              return first !== 0 ? first : a2.localeCompare(b2, undefined, { sensitivity: 'base' });
            })
            .map(([compositeKey, group]) => {
              const [key1, key2] = compositeKey.split('||');
              const groupCount = group.length;
              const row: ResultRow = {
                '计算范围（按照一级分类）': key1,
                '计算范围（按照二级分类）': key2,
                '条数': groupCount
              };
              scoreFieldIds.forEach((fieldId, i) => {
                const avg = group.reduce((sum, r) => sum + (r.scores[fieldId] || 0), 0) / groupCount;
                row[`${scoreFieldNames[i]}(分数)`] = formatNumber(avg);
              });
              return row;
            })
        };
        sections.push(level2Section);
      }
      setResultSections(sections);
    } catch (err) {
      console.error(err);
      setError('统计发生异常，请确认字段选择正确并刷新插件后重试。');
    } finally {
      setComputing(false);
    }
  };

  const handleCopy = async () => {
    if (!resultSections.length) return;
    const output = buildTableOutput(resultSections);
    const htmlOutput = buildHtmlTableOutput(resultSections);
    const finishCopy = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    };

    const fallbackCopy = () => {
      const textarea = document.createElement('textarea');
      textarea.value = output;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.top = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const successful = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (successful) {
        finishCopy();
      } else {
        throw new Error('execCommand copy failed');
      }
    };

    try {
      if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem) {
        const clipboardItems: Record<string, Blob> = {
          'text/plain': new Blob([output], { type: 'text/plain' }),
          'text/html': new Blob([htmlOutput], { type: 'text/html' })
        };
        await navigator.clipboard.write([new ClipboardItem(clipboardItems)]);
        finishCopy();
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(output);
        finishCopy();
      } else {
        fallbackCopy();
      }
    } catch (err) {
      console.warn('Clipboard write failed, fallback to textarea copy', err);
      fallbackCopy();
    }
  };

  return (
    <div className="app-container">
      <h1>多维表格分类统计</h1>
      <p className="description">选择分数字段和分类字段进行统计。分类字段按选择顺序确定层级（先选一级，后选二级）。</p>

      {loading ? (
        <div className="status">加载中，请稍候...</div>
      ) : error ? (
        <div className="error">{error}</div>
      ) : (
        <>
          <section className="panel">
            <label>要统计的分数字段（可多选）：</label>
            {scoreFieldOptions.length ? (
              <MultiSelectDropdown
                options={scoreFieldOptions}
                selected={scoreFieldIds}
                onChange={setScoreFieldIds}
                mode="multi"
                placeholder="请选择分数字段"
              />
            ) : (
              <div className="hint">当前表中未检测到数值字段。</div>
            )}
          </section>

          <section className="panel">
            <label>分类字段（可多选，按顺序选择确定层级）：</label>
            {categoryFieldOptions.length ? (
              <MultiSelectDropdown
                options={categoryFieldOptions}
                selected={categoryFieldIds}
                onChange={setCategoryFieldIds}
                mode="multi"
                placeholder="请选择分类字段"
              />
            ) : (
              <div className="hint">当前表中未检测到分类字段。</div>
            )}
            {categoryFieldIds.length > 0 && (
              <div className="hint" style={{ marginTop: '10px' }}>
                已选择 {categoryFieldIds.length} 个字段：
                {categoryFieldIds.map((id, idx) => {
                  const field = allFields.find(f => f.id === id);
                  const levelName = idx === 0 ? '（一级）' : idx === 1 ? '（二级）' : `（${idx + 1}级）`;
                  return <div key={id} style={{ paddingLeft: '10px' }}>{idx + 1}. {field?.name} {levelName}</div>;
                })}
              </div>
            )}
          </section>

          <section className="panel actions">
            <button className="primary-button" onClick={handleSubmit} disabled={computing || !!summary}>
              {computing ? '统计中...' : '开始统计'}
            </button>
            <span className="helper-text">{summary}</span>
          </section>

          {resultSections.length > 0 && (
            <section className="panel result-panel">
              <div className="result-header">
                <strong>统计结果（TSV 格式，可直接粘贴到表格）</strong>
                <button className="copy-button" onClick={handleCopy}>{copied ? '已复制' : '复制结果'}</button>
              </div>
              {resultSections.map(section => (
                <ResultTable key={section.title} title={section.title} rows={section.rows} headers={section.headers} />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default App;

import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Send,
  Wand2,
} from 'lucide-react';
import { generateSvgLayers, saveNoticeApi } from '../lib/apiClient';
import { ROOM_308_SVG_TEMPLATES, sanitizeSvg } from '../lib/svgTemplates';

interface LayerStudioPanelProps {
  uid: string;
  authorName: string;
  canWrite: boolean;
  onRefresh: () => Promise<void>;
  onLog: (action: string, details: string) => void;
}

interface ParsedLayer {
  index: number;
  id: string;
  name: string;
  visible: boolean;
}

interface ParsedTextNode {
  index: number;
  text: string;
  fill: string;
}

interface ParsedShapeColor {
  index: number;
  tag: string;
  fill: string;
}

export const LayerStudioPanel: React.FC<LayerStudioPanelProps> = ({
  canWrite,
  onRefresh,
}) => {
  const [svgMarkup, setSvgMarkup] = useState<string>(ROOM_308_SVG_TEMPLATES[0].svg);
  const [activeTemplateId, setActiveTemplateId] = useState<string>(ROOM_308_SVG_TEMPLATES[0].id);
  const [aiPrompt, setAiPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishNoticeMsg, setPublishNoticeMsg] = useState<string | null>(null);

  const sanitizedSvg = useMemo(() => sanitizeSvg(svgMarkup), [svgMarkup]);

  const parsed = useMemo(() => {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(sanitizedSvg, 'image/svg+xml');
      const svgEl = doc.querySelector('svg');
      if (!svgEl) {
        return { layers: [] as ParsedLayer[], texts: [] as ParsedTextNode[], colors: [] as ParsedShapeColor[] };
      }

      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const layers: ParsedLayer[] = groups.map((g, idx) => ({
        index: idx,
        id: g.getAttribute('id') || `layer-${idx + 1}`,
        name: g.getAttribute('data-layer-name') || g.getAttribute('id') || `Layer ${idx + 1}`,
        visible: g.getAttribute('display') !== 'none' && g.getAttribute('opacity') !== '0',
      }));

      const textEls = Array.from(svgEl.querySelectorAll('text'));
      const texts: ParsedTextNode[] = textEls.map((t, idx) => ({
        index: idx,
        text: t.textContent ?? '',
        fill: t.getAttribute('fill') || '#0F172A',
      }));

      const shapeEls = Array.from(svgEl.querySelectorAll('rect, circle, path'));
      const colors: ParsedShapeColor[] = shapeEls.slice(0, 8).map((s, idx) => ({
        index: idx,
        tag: s.tagName.toLowerCase(),
        fill: s.getAttribute('fill') || '#2563EB',
      }));

      return { layers, texts, colors };
    } catch {
      return { layers: [], texts: [], colors: [] };
    }
  }, [sanitizedSvg]);

  const mutateSvg = (mutator: (svgEl: SVGSVGElement) => void) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitizedSvg, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    mutator(svgEl);
    const serializer = new XMLSerializer();
    setSvgMarkup(sanitizeSvg(serializer.serializeToString(svgEl)));
  };

  const toggleLayer = (idx: number) => {
    mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[idx];
      if (!target) return;
      const hidden = target.getAttribute('display') === 'none';
      if (hidden) target.removeAttribute('display');
      else target.setAttribute('display', 'none');
    });
  };

  const moveLayer = (idx: number, dir: -1 | 1) => {
    mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[idx];
      const swapWith = groups[idx + dir];
      if (!target || !swapWith) return;
      if (dir === -1) svgEl.insertBefore(target, swapWith);
      else svgEl.insertBefore(swapWith, target);
    });
  };

  const updateTextNode = (idx: number, newText: string, newFill?: string) => {
    mutateSvg((svgEl) => {
      const textEls = Array.from(svgEl.querySelectorAll('text'));
      const target = textEls[idx];
      if (!target) return;
      target.textContent = newText;
      if (newFill) target.setAttribute('fill', newFill);
    });
  };

  const updateShapeFill = (idx: number, newFill: string) => {
    mutateSvg((svgEl) => {
      const shapeEls = Array.from(svgEl.querySelectorAll('rect, circle, path'));
      const target = shapeEls[idx];
      if (!target) return;
      target.setAttribute('fill', newFill);
    });
  };

  const handleExportSvg = () => {
    const blob = new Blob([sanitizedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `room308-${activeTemplateId}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePublishToNotices = async () => {
    if (!canWrite) return;
    setPublishing(true);
    setPublishNoticeMsg(null);
    try {
      await saveNoticeApi(null, {
        title: `Visual Notice: ${ROOM_308_SVG_TEMPLATES.find((t) => t.id === activeTemplateId)?.name || 'Room 308 Graphic'}`,
        body: 'Published from Room 308 Layer Studio.',
        priority: 'important',
        pinned: false,
        svgGraphic: sanitizedSvg,
      });
      setPublishNoticeMsg('Published to Room 308 Notice Board.');
      await onRefresh();
    } finally {
      setPublishing(false);
    }
  };

  const handleGenerateAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setGenerating(true);
    setApiError(null);
    try {
      const data = await generateSvgLayers(aiPrompt);
      if (data.svg) {
        setSvgMarkup(sanitizeSvg(data.svg));
        setActiveTemplateId('custom-ai-graphic');
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Could not generate SVG graphic.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Notice Layer Studio</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Toggle SVG layers, edit text live, restyle colors, and export or publish to Notices
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export .SVG
          </button>
          {canWrite && (
            <button
              type="button"
              disabled={publishing}
              onClick={handlePublishToNotices}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              {publishing ? 'Publishing...' : 'Publish to Notices'}
            </button>
          )}
        </div>
      </div>

      {publishNoticeMsg && (
        <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-800 dark:text-blue-200">
          {publishNoticeMsg}
        </div>
      )}

      {/* Template Picker & Optional AI Prompt */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 flex flex-wrap items-center gap-2">
          {ROOM_308_SVG_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setActiveTemplateId(tpl.id);
                setSvgMarkup(tpl.svg);
                setApiError(null);
              }}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                activeTemplateId === tpl.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tpl.name}
            </button>
          ))}
        </div>

        <form onSubmit={handleGenerateAi} className="lg:col-span-5 flex items-center gap-2">
          <input
            type="text"
            maxLength={300}
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="Optional: generate layered SVG (requires paid key)..."
            className="flex-1 min-h-[44px] px-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-4 h-4" />
            {generating ? 'Generating...' : 'Generate'}
          </button>
        </form>
      </div>

      {apiError && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
          {apiError}
        </div>
      )}

      {/* Main Canvas + Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
          <div
            className="w-full rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800"
            dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
          />
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white mb-3">
              <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Layers ({parsed.layers.length})</span>
            </div>
            {parsed.layers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No &lt;g&gt; layers detected.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {parsed.layers.map((layer, idx) => (
                  <div key={`${layer.id}_${idx}`} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className={`font-medium truncate ${layer.visible ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400 line-through'}`}>
                      {layer.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveLayer(idx, -1)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        title="Move Layer Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === parsed.layers.length - 1}
                        onClick={() => moveLayer(idx, 1)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        title="Move Layer Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLayer(idx)}
                        className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                        title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                      >
                        {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
              Editable Text Copy
            </h3>
            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {parsed.texts.map((t) => (
                <div key={t.index} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={t.text}
                    onChange={(e) => updateTextNode(t.index, e.target.value)}
                    className="flex-1 px-2.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <input
                    type="color"
                    value={t.fill.startsWith('#') && t.fill.length === 7 ? t.fill : '#0F172A'}
                    onChange={(e) => updateTextNode(t.index, t.text, e.target.value)}
                    aria-label="Text color"
                    className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
              Shape Fill Colors
            </h3>
            <div className="flex flex-wrap gap-3">
              {parsed.colors.map((c) => (
                <label key={c.index} className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="color"
                    value={c.fill.startsWith('#') && c.fill.length === 7 ? c.fill : '#2563EB'}
                    onChange={(e) => updateShapeFill(c.index, e.target.value)}
                    className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                  <span className="capitalize">{c.tag} {c.index + 1}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

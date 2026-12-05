import React, { useCallback, useEffect, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDate, formatSourceType, type KnowledgeRecord, type ProjectSummary } from '../types';
import type { AppRoute } from '../components/Layout';

const TYPE_ACCENTS: Record<string, { border: string; label: string }> = {
  meeting: { border: 'border-blue-300', label: 'text-blue-700' },
  email: { border: 'border-sky-300', label: 'text-sky-700' },
  document: { border: 'border-slate-300', label: 'text-slate-700' },
  discussion: { border: 'border-indigo-300', label: 'text-indigo-700' },
  problem_solution: { border: 'border-amber-300', label: 'text-amber-700' },
  decision: { border: 'border-violet-400', label: 'text-violet-700' },
  report: { border: 'border-emerald-400', label: 'text-emerald-700' },
};

function EchoNodeComponent({ data, selected }: NodeProps) {
  const nodeData = data as {
    id: string;
    title: string;
    source_type: string;
    project: string;
    created_date: string;
  };
  const accent = TYPE_ACCENTS[nodeData.source_type] || TYPE_ACCENTS.document;

  return (
    <div
      className={`w-[240px] bg-white rounded-lg border px-3.5 py-2.5 shadow-sm transition-shadow ${
        selected ? 'ring-2 ring-blue-600 border-blue-600' : accent.border
      }`}
    >
      <Handle type="target" position={Position.Left} className="!bg-slate-400 !w-2 !h-2" />
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className={`font-semibold uppercase ${accent.label}`}>
          {formatSourceType(nodeData.source_type)}
        </span>
        <span className="text-slate-500">{nodeData.id}</span>
      </div>
      <div className="mt-1 text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
        {nodeData.title}
      </div>
      <div className="mt-1.5 text-[10px] text-slate-500 flex items-center justify-between">
        <span>{nodeData.project}</span>
        <span className="font-mono tabular-nums">{formatDate(nodeData.created_date)}</span>
      </div>
      <Handle type="source" position={Position.Right} className="!bg-slate-400 !w-2 !h-2" />
    </div>
  );
}

const nodeTypes = { echoNode: EchoNodeComponent };

interface KnowledgeGraphPageProps {
  initialFocusId?: string;
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function KnowledgeGraphPage({ initialFocusId, onNavigate }: KnowledgeGraphPageProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [relationTypes, setRelationTypes] = useState<string[]>([]);

  const [projectFilter, setProjectFilter] = useState('all');
  const [relationFilter, setRelationFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [focusId, setFocusId] = useState(initialFocusId || '');
  const [selectedRecord, setSelectedRecord] = useState<KnowledgeRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ projects: ProjectSummary[] }>('/api/projects')
      .then((res) => setProjects(res.projects))
      .catch(() => {});
  }, []);

  const loadGraph = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        project_id: projectFilter,
        relation_type: relationFilter,
        search: searchTerm,
        focus_id: focusId,
      });
      const res = await apiFetch<{
        nodes: Node[];
        edges: Edge[];
        relationTypes: string[];
      }>(`/api/graph?${params.toString()}`);

      setNodes(res.nodes);
      setEdges(
        res.edges.map((e) => ({
          ...e,
          style: { stroke: '#64748B', strokeWidth: 1.5 },
          labelStyle: { fontSize: 10, fill: '#334155', fontWeight: 500 },
          labelBgStyle: { fill: '#F8FAFC', fillOpacity: 0.9 },
        }))
      );
      setRelationTypes(res.relationTypes);

      if (focusId) {
        const focusedNode = res.nodes.find((n) => n.id === focusId);
        if (focusedNode) {
          setSelectedRecord((focusedNode.data as any).record);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [projectFilter, relationFilter, searchTerm, focusId, setNodes, setEdges]);

  useEffect(() => {
    loadGraph();
  }, [loadGraph]);

  const handleNodeClick = (_: React.MouseEvent, node: Node) => {
    const rec = (node.data as any).record as KnowledgeRecord | undefined;
    if (rec) setSelectedRecord(rec);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Knowledge Graph Explorer
          </h1>
          <p className="text-sm text-slate-600">
            Interactive relationship map dynamically generated from database records, decisions, and incident chains.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setProjectFilter('proj-alpha');
              setFocusId('REC-066');
            }}
            className="px-3 py-1.5 text-xs font-medium text-violet-700 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100 whitespace-nowrap"
          >
            Trace Project Alpha DB Migration (ADR-001)
          </button>
          {focusId && (
            <button
              onClick={() => {
                setFocusId('');
                setSelectedRecord(null);
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              Clear Focus ({focusId})
            </button>
          )}
        </div>
      </div>

      {/* Controls Toolbar */}
      <div className="p-3 bg-white border border-slate-200 rounded-xl flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter graph by project, employee, entity, or ID..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <select
          value={projectFilter}
          onChange={(e) => {
            setFocusId('');
            setProjectFilter(e.target.value);
          }}
          className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>

        <select
          value={relationFilter}
          onChange={(e) => setRelationFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All Relationship Types</option>
          {relationTypes.map((rt) => (
            <option key={rt} value={rt}>{rt.replace(/_/g, ' ')}</option>
          ))}
        </select>

        <div className="text-xs font-mono text-slate-500 tabular-nums px-2">
          {nodes.length} nodes · {edges.length} edges
        </div>
      </div>

      {/* Full Canvas Graph + Side Inspector */}
      <div className="relative h-[calc(100vh-270px)] min-h-[540px] bg-white border border-slate-200 rounded-xl overflow-hidden flex">
        <div className="flex-1 h-full relative">
          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">
              Building dynamic organizational graph...
            </div>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeClick={handleNodeClick}
              nodeTypes={nodeTypes}
              fitView
              minZoom={0.2}
              maxZoom={1.6}
            >
              <Background color="#E2E8F0" gap={20} />
              <Controls />
              <MiniMap zoomable pannable nodeStrokeWidth={2} />
            </ReactFlow>
          )}
        </div>

        {selectedRecord && (
          <div className="w-80 sm:w-96 border-l border-slate-200 bg-white p-5 overflow-y-auto shrink-0 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-blue-700 font-semibold">{selectedRecord.id}</span>
              <button
                onClick={() => setSelectedRecord(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
                aria-label="Close node inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <div className="text-xs text-slate-500">
                {formatSourceType(selectedRecord.source_type)} · {selectedRecord.project} · {formatDate(selectedRecord.created_date)}
              </div>
              <h2 className="font-display text-base font-semibold text-slate-900 mt-1">
                {selectedRecord.title}
              </h2>
            </div>
            <div className="text-xs text-slate-600">
              Author: <span className="font-medium text-slate-900">{selectedRecord.author}</span> ({selectedRecord.department})
            </div>
            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-3">
              {selectedRecord.content}
            </p>
            <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
              <button
                onClick={() => setFocusId(selectedRecord.id)}
                className="w-full px-3 py-2 text-xs font-medium text-violet-700 bg-violet-50 border border-violet-200 rounded-lg hover:bg-violet-100"
              >
                Isolate 2-Hop Causal Lineage
              </button>
              <button
                onClick={() => onNavigate('record-detail', selectedRecord.id)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                Open Full Record Details <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

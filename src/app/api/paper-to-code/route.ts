import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth/session';

export async function POST(req: Request) {
  try {
    const { paperId, framework = 'pytorch' } = await req.json();

    if (!paperId) {
      return NextResponse.json({ error: 'paperId is required' }, { status: 400 });
    }

    const paper = db.getPaperById(paperId);
    if (!paper) {
      return NextResponse.json({ error: 'Paper not found' }, { status: 404 });
    }

    const user = getSessionUser(req);
    if (!db.isProjectAccessible(paper.projectId, user?.id)) {
      return NextResponse.json(
        { error: 'Forbidden: Access denied to generate code for this paper' },
        { status: 403 }
      );
    }

    const analysis = db.getAnalysisByPaper(paperId);
    const cleanTitle = paper.title.replace(/^\[DEMO.*?\]\s*/i, '').trim();
    const modelName = analysis?.model && analysis.model !== 'Not specified' ? analysis.model : 'Model Architecture (Not explicitly extracted)';
    const datasetName = analysis?.dataset && analysis.dataset !== 'Not specified' ? analysis.dataset : 'Dataset (Configure path manually)';
    const metricsList = analysis?.evaluationMetrics?.length ? analysis.evaluationMetrics.join(', ') : 'accuracy, macro_f1';
    const preprocessingList = analysis?.preprocessing?.length ? analysis.preprocessing : ['Standard text/feature normalization'];
    const trainingSetup = analysis?.trainingSetup || 'Configure learning rate, batch size, and epochs per manuscript';

    const starterCode = `# ==============================================================================
# AI-GENERATED REFERENCE IMPLEMENTATION (${String(framework).toUpperCase()})
# DISCLAIMER: Deterministic starter scaffold synthesized from extracted paper
# metadata and structured analysis. NOT the authors' official code repository.
# Paper: "${cleanTitle}" (${paper.publicationYear})
# Extracted Model: ${modelName}
# Extracted Dataset: ${datasetName}
# Extracted Metrics: ${metricsList}
# ==============================================================================

import os
import json
from dataclasses import dataclass, field
from typing import List, Dict, Any

@dataclass
class ExperimentConfig:
    paper_id: str = ${JSON.stringify(paper.id)}
    paper_title: str = ${JSON.stringify(cleanTitle)}
    model_architecture: str = ${JSON.stringify(modelName)}
    dataset_name: str = ${JSON.stringify(datasetName)}
    evaluation_metrics: List[str] = field(default_factory=lambda: ${JSON.stringify(analysis?.evaluationMetrics || ['macro_f1', 'accuracy'])})
    preprocessing_steps: List[str] = field(default_factory=lambda: ${JSON.stringify(preprocessingList)})
    training_notes: str = ${JSON.stringify(trainingSetup)}
    seed: int = 42
    batch_size: int = 16
    learning_rate: float = 2e-5
    epochs: int = 5


def preprocess_records(records: List[Dict[str, Any]], config: ExperimentConfig) -> List[Dict[str, Any]]:
    """Apply manuscript-derived preprocessing pipeline."""
    # Extracted steps: ${preprocessingList.join(' -> ')}
    return [r for r in records if r]


def build_pipeline(config: ExperimentConfig):
    """Initialize ${framework} model backbone based on extracted architecture."""
    print(f"[Reference Scaffold] Paper: {config.paper_title}")
    print(f"[Reference Scaffold] Target Architecture: {config.model_architecture}")
    print(f"[Reference Scaffold] Target Dataset: {config.dataset_name}")
    print(f"[Reference Scaffold] Training Notes: {config.training_notes}")
    return config


if __name__ == "__main__":
    cfg = ExperimentConfig()
    build_pipeline(cfg)
    print("Verify all hyperparameters against the original manuscript before execution.")
`;

    return NextResponse.json({
      paperTitle: paper.title,
      disclaimer:
        'Deterministic AI-generated reference scaffold derived from extracted paper metadata. Not the authors’ official repository.',
      sourceType: 'deterministic_local_scaffold',
      framework,
      extractedMetadata: {
        model: modelName,
        dataset: datasetName,
        metrics: analysis?.evaluationMetrics || [],
        hasStructuredAnalysis: Boolean(analysis),
      },
      code: starterCode,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

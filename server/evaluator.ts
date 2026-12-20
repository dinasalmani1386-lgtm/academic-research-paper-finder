import type {
  EvaluationCase,
  EvaluationCaseResult,
  EvaluationReport,
  StrictnessLevel,
} from '../shared/types.ts';
import { evaluatePaperBatch } from './semanticEngine.ts';

export const BENCHMARK_EVALUATION_CASES: EvaluationCase[] = [
  {
    id: 'eval-1',
    scenario: 'مرتبط مستقیم (متن کامل)',
    topicTitle: 'Application of Deep Learning in Medical Image Processing',
    topicDescription: 'مقالات مرتبط با استفاده از شبکه‌های عصبی عمیق برای تحلیل تصاویر پزشکی، تشخیص بیماری‌ها و پردازش تصاویر MRI و CT.',
    paperTitle: 'Automated Brain Tumor Segmentation in Multi-Modal MRI Using 3D U-Net Architectures',
    paperText:
      'Methodology: We propose a 3D convolutional encoder-decoder neural network trained on BraTS multi-modal MRI scans (T1, T1ce, T2, FLAIR). Experiments: Evaluated using 5-fold cross validation on 1,250 clinical MRI volumes. Results: Our deep neural architecture accurately segments enhancing tumor, tumor core, and whole tumor regions directly from MRI slices, improving clinical diagnostic planning.',
    paperLanguage: 'en',
    basis: 'full_text',
    expectedRelevant: true,
  },
  {
    id: 'eval-2',
    scenario: 'مرتبط معنایی با واژگان متفاوت',
    topicTitle: 'Application of Deep Learning in Medical Image Processing',
    topicDescription: 'مقالات مرتبط با استفاده از شبکه‌های عصبی عمیق برای تحلیل تصاویر پزشکی، تشخیص بیماری‌ها و پردازش تصاویر MRI و CT.',
    paperTitle: 'Convolutional Neural Representations for Early Lung Nodule Detection on Low-Dose Chest CT',
    paperText:
      'Abstract: Early screening of pulmonary malignancies benefits from hierarchical visual representations. We construct a multi-scale residual convolutional network operating on 3D volumetric computed tomography patches to detect and classify suspicious nodules without handcrafted descriptors. Tested across two hospital CT cohorts, the classifier demonstrates reliable sensitivity with fewer false alarms.',
    paperLanguage: 'en',
    basis: 'abstract',
    expectedRelevant: true,
  },
  {
    id: 'eval-3',
    scenario: 'شباهت ظاهری فریبنده (ذکر صرف در مقدمه)',
    topicTitle: 'Application of Deep Learning in Medical Image Processing',
    topicDescription: 'مقالات مرتبط با استفاده از شبکه‌های عصبی عمیق برای تحلیل تصاویر پزشکی، تشخیص بیماری‌ها و پردازش تصاویر MRI و CT.',
    paperTitle: 'Data Privacy Compliance and Hospital Billing Optimization in Cloud Radiology Archives',
    paperText:
      'Introduction: Deep learning and medical image processing have attracted wide interest in recent years for MRI and CT analysis. However, this paper does NOT study neural networks or image analysis. Methodology: We propose a role-based encryption key rotation protocol and GDPR audit schema for billing records stored in cloud PACS servers. Experiments: We measure database latency and SQL query throughput under synthetic hospital invoice workloads.',
    paperLanguage: 'en',
    basis: 'full_text',
    expectedRelevant: false,
  },
  {
    id: 'eval-4',
    scenario: 'کاملاً نامرتبط (حوزه متفاوت)',
    topicTitle: 'Application of Deep Learning in Medical Image Processing',
    topicDescription: 'مقالات مرتبط با استفاده از شبکه‌های عصبی عمیق برای تحلیل تصاویر پزشکی، تشخیص بیماری‌ها و پردازش تصاویر MRI و CT.',
    paperTitle: 'Deep Reinforcement Learning for Autonomous Drone Navigation in Agricultural Fields',
    paperText:
      'Abstract: We train a deep neural network policy via PPO to guide quadrotor drones through orchard rows while avoiding branches and estimating soil irrigation routes. Experiments are conducted in a Gazebo simulation and outdoor vineyard flights.',
    paperLanguage: 'en',
    basis: 'abstract',
    expectedRelevant: false,
  },
  {
    id: 'eval-5',
    scenario: 'مقایسه بین‌زبانی (ورودی فارسی، مقاله انگلیسی)',
    topicTitle: 'تشخیص نفوذ در شبکه‌های اینترنت اشیا با استفاده از یادگیری ماشین',
    topicDescription: 'شناسایی حملات سایبری، ترافیک مخرب و ناهنجاری در دستگاه‌های IoT با الگوریتم‌های یادگیری ماشین یا یادگیری عمیق.',
    paperTitle: 'Lightweight Anomaly-Based Intrusion Detection Framework for Resource-Constrained IoT Gateways',
    paperText:
      'Methodology: We deploy a quantized random forest and autoencoder pipeline on edge IoT gateways to inspect MQTT and CoAP packet flows and identify botnet, DoS, and spoofing intrusions. Results: Evaluated on BoT-IoT and TON_IoT traffic benchmarks with minimal memory footprint.',
    paperLanguage: 'en',
    basis: 'full_text',
    expectedRelevant: true,
  },
  {
    id: 'eval-6',
    scenario: 'مقایسه بین‌زبانی (ورودی انگلیسی، مقاله فارسی)',
    topicTitle: 'Natural Language Processing for Persian Sentiment Analysis',
    topicDescription: 'Sentiment classification, opinion mining, and transformer or neural NLP models applied to Persian reviews and social media.',
    paperTitle: 'تحلیل احساسات دیدگاه‌های کاربران فارسی‌زبان در شبکه‌های اجتماعی با استفاده از مدل زبانی ParsBERT',
    paperText:
      'روش تحقیق: در این پژوهش از معماری ترنسفورمر ParsBERT به همراه لایه طبقه‌بندی تطبیق‌پذیر برای تشخیص قطبیت مثبت، منفی و خنثی نظرات فارسی کاربران دیجی‌کالا و اسنپ‌فود استفاده شده است. آزمایش‌ها: ارزیابی روی ۳۵ هزار نظر برچسب‌خورده انجام و با روش‌های پایه مقایسه شد.',
    paperLanguage: 'fa',
    basis: 'full_text',
    expectedRelevant: true,
  },
  {
    id: 'eval-7',
    scenario: 'واژگان مشترک بدون ارتباط مفهومی (مالی و نه پزشکی)',
    topicTitle: 'تشخیص سرطان پستان در تصاویر ماموگرافی با شبکه‌های عصبی',
    topicDescription: 'استفاده از بینایی ماشین و یادگیری عمیق برای تشخیص توده‌های خوش‌خیم و بدخیم در تصاویر ماموگرافی.',
    paperTitle: 'Evaluating Patient Travel Costs and Insurance Reimbursement Policies for Screening Clinics',
    paperText:
      'Abstract: Breast cancer screening programs utilizing mammography clinics face geographic inequality. This health-economics survey analyzes household travel expenses, wait-time diaries, and insurance reimbursement policies across twelve provinces without performing image processing or predictive modeling.',
    paperLanguage: 'en',
    basis: 'abstract',
    expectedRelevant: false,
  },
  {
    id: 'eval-8',
    scenario: 'مقاله مروری مرتبط',
    topicTitle: 'Application of Deep Learning in Medical Image Processing',
    topicDescription: 'مقالات مرتبط با استفاده از شبکه‌های عصبی عمیق برای تحلیل تصاویر پزشکی، تشخیص بیماری‌ها و پردازش تصاویر MRI و CT.',
    paperTitle: 'A Comprehensive Survey of Transformer Architectures for Clinical MRI and CT Reconstruction',
    paperText:
      'Abstract: This review systematically examines vision transformers and hybrid CNN-transformer models developed for low-dose CT denoising, accelerated MRI reconstruction, and cross-modality medical image synthesis between 2020 and 2025, comparing datasets, loss functions, and clinical validation protocols.',
    paperLanguage: 'en',
    basis: 'abstract',
    expectedRelevant: true,
  },
];

export async function runQualityEvaluation(
  strictness: StrictnessLevel,
  customCases?: EvaluationCase[]
): Promise<EvaluationReport> {
  const cases = customCases && customCases.length > 0 ? customCases : BENCHMARK_EVALUATION_CASES;

  // Group by topic so each evaluation group shares its semantic context cleanly
  const grouped = new Map<string, EvaluationCase[]>();
  for (const item of cases) {
    const key = `${item.topicTitle}|||${item.topicDescription}`;
    const list = grouped.get(key) ?? [];
    list.push(item);
    grouped.set(key, list);
  }

  const results: EvaluationCaseResult[] = [];

  for (const groupCases of grouped.values()) {
    const first = groupCases[0];
    const verdicts = await evaluatePaperBatch({
      topicTitle: first.topicTitle,
      topicDescription: first.topicDescription,
      requiredFocusSummary: first.topicDescription,
      coreConcepts: [],
      strictness,
      papers: groupCases.map((c) => ({
        id: c.id,
        title: c.paperTitle,
        content: c.paperText,
        basis: c.basis,
        detectedLanguage: c.paperLanguage,
      })),
    });

    const byId = new Map(verdicts.map((v) => [v.id, v]));
    for (const item of groupCases) {
      const verdict = byId.get(item.id);
      const predictedRelevant = Boolean(verdict?.accepted);
      let outcome: 'TP' | 'FP' | 'TN' | 'FN';
      if (predictedRelevant && item.expectedRelevant) outcome = 'TP';
      else if (predictedRelevant && !item.expectedRelevant) outcome = 'FP';
      else if (!predictedRelevant && !item.expectedRelevant) outcome = 'TN';
      else outcome = 'FN';

      results.push({
        ...item,
        predictedRelevant,
        outcome,
        reasonFa: verdict?.reasonFa ?? '',
      });
    }
  }

  const tp = results.filter((r) => r.outcome === 'TP').length;
  const fp = results.filter((r) => r.outcome === 'FP').length;
  const tn = results.filter((r) => r.outcome === 'TN').length;
  const fn = results.filter((r) => r.outcome === 'FN').length;

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    id: `eval-run-${Date.now()}`,
    ranAt: new Date().toISOString(),
    strictness,
    tp,
    fp,
    tn,
    fn,
    precision,
    recall,
    f1,
    cases: results,
  };
}

import type { Metadata } from 'next';
import { DailyImpactAnimation } from '../../_components/DailyImpactAnimation';

export const metadata: Metadata = { title: 'أثرنا' };

export default function ImpactPage() {
  return <DailyImpactAnimation status="unavailable" />;
}

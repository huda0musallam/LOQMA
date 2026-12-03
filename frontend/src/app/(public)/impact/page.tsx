import type { Metadata } from 'next';
import { ImpactExperience } from '../../_components/ImpactExperience';

export const metadata: Metadata = { title: 'أثرنا' };

export default function ImpactPage() {
  return <ImpactExperience />;
}

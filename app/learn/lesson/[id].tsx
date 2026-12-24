import { useLocalSearchParams, useRouter } from 'expo-router';

import { LessonScreen, type LessonTool } from '@/features/learn/LessonScreen';

const routes = {
  breathe: '/practice/breathe',
  grounding: '/practice/grounding',
  urge: '/recovery/urge',
  help: '/help',
  plan: '/plan/wizard',
} as const satisfies Record<LessonTool, string>;

export default function LessonRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LessonScreen key={id} id={id} onClose={() => router.back()} onTool={(tool) => router.push(routes[tool])} />;
}

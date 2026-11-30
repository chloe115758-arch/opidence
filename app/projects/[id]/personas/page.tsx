import { Locked } from "@/components/Locked";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Locked title="페르소나" topic="페르소나는" params={params} />;
}

import { Locked } from "@/components/Locked";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Locked title="기능 도출" topic="MVP 기능은" params={params} />;
}

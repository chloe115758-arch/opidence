import { Locked } from "@/components/Locked";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Locked title="결론" topic="결론은" params={params} />;
}

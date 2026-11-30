import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHead } from "@/components/Page";
import { ProjectForm } from "@/components/ProjectForm";
import { getProject } from "@/lib/data";

type Params = Promise<{ id: string }>;

// 목적·가설 고치기. 프로젝트 이름도 여기서 고친다.
export default function EditProject({ params }: { params: Params }) {
  return (
    <>
      <PageHead title="프로젝트 정보 수정" sub="프로젝트 이름, 리서치 목적, 가설을 고칠 수 있어요." />
      <Suspense fallback={<section className="card" role="status" aria-busy="true" style={{ minHeight: 320 }}><span className="sr-only">불러오는 중…</span></section>}>
        <Form params={params} />
      </Suspense>
    </>
  );
}

async function Form({ params }: { params: Params }) {
  await connection();
  const project = await getProject((await params).id);
  if (!project) notFound();
  return <ProjectForm project={project} />;
}

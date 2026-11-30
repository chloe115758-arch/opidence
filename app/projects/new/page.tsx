import { PageHead } from "@/components/Page";
import { ProjectForm } from "@/components/ProjectForm";

export default function NewProject() {
  return (
    <>
      <PageHead title="새 프로젝트" sub="이름만 정하면 시작할 수 있어요. 목적과 가설은 나중에 써도 돼요." />
      <ProjectForm />
    </>
  );
}

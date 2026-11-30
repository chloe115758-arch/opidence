import { Typography } from "@montage-ui/core";
import { ProjectForm } from "@/components/ProjectForm";

export default function NewProject() {
  return (
    <div className="space-y-8">
      <div>
        <Typography as="h1" variant="title3" weight="bold" display="block">
          새 프로젝트
        </Typography>
        <p className="mt-2 text-fg-2">이름만 정하면 시작할 수 있어요. 목적과 가설은 나중에 써도 돼요.</p>
      </div>
      <ProjectForm />
    </div>
  );
}

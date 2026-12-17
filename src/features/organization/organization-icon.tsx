import {
  Boxes,
  BrainCircuit,
  Braces,
  Code2,
  Container,
  Database,
  FileCode2,
  FlaskConical,
  FolderKanban,
  GitBranch,
  Layers3,
  Paintbrush,
  PanelsTopLeft,
  Puzzle,
  Server,
  ShieldCheck,
  Smartphone,
  Terminal,
  Wind,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { resourceIconKeys } from "@/features/resources/types";

const icons: Record<(typeof resourceIconKeys)[number], LucideIcon> = {
  Boxes,
  BrainCircuit,
  Braces,
  Code2,
  Container,
  Database,
  FileCode2,
  FlaskConical,
  FolderKanban,
  GitBranch,
  Layers3,
  Paintbrush,
  PanelsTopLeft,
  Puzzle,
  Server,
  ShieldCheck,
  Smartphone,
  Terminal,
  Wind,
  Wrench,
};

function isResourceIconKey(iconKey: string): iconKey is keyof typeof icons {
  return Object.prototype.hasOwnProperty.call(icons, iconKey);
}

export function OrganizationIcon({ iconKey, size = 18 }: { iconKey: string | null; size?: number }) {
  const Icon = iconKey && isResourceIconKey(iconKey) ? icons[iconKey] : Boxes;
  return <Icon size={size} aria-hidden="true" />;
}

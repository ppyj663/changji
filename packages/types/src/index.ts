export const severities = ['error', 'warn', 'info'] as const;
export type Severity = (typeof severities)[number];

export const platforms = ['jimeng', 'kling', 'generic', 'xiaoyunque', 'doubao'] as const;
export type Platform = (typeof platforms)[number];

export interface Source {
  /** 相对于项目根目录的路径，统一使用 /。 */
  file: string;
  line: number;
  column?: number;
  field?: string;
}

export interface Located {
  source: Source;
}

export function fieldSource(value: Located, field: string): Source {
  const prefix = value.source.field;
  const path = prefix ? prefix + (field.startsWith('[') ? '' : '.') + field : field;
  return { ...value.source, field: path };
}

export interface Diagnostic {
  code: string;
  severity: Severity;
  message: string;
  source: Source;
  suggestion: string;
}

export interface RuleSetting {
  enabled: boolean;
  severity?: Severity;
  maxStep?: number;
  checkReverseAngle?: boolean;
}

export interface ProjectConfig extends Located {
  title: string;
  version: 1;
  rules: Record<string, RuleSetting>;
  exportPlatforms: Platform[];
}

export interface TextDocument extends Located {
  text: string;
}

export interface NamedEntity extends Located {
  id: string;
  name: string;
  description?: string;
}

export interface Relationship {
  character: string;
  description: string;
}

export interface Character extends NamedEntity {
  aliases: string[];
  appearanceLock: Record<string, string>;
  personality?: string;
  relationships: Relationship[];
}

export type Location = NamedEntity;
export type Prop = NamedEntity;

export interface Term extends Located {
  preferred: string;
  variants: string[];
}

export interface TimeRange {
  start: number;
  end: number;
}

export interface EpisodeTimeline extends TimeRange {
  track: string;
}

export interface CharacterInShot extends Located {
  id: string;
  name?: string;
  appearance: Record<string, string>;
  clothing?: string;
  makeup?: string;
  changeReason?: string;
}

export interface PropChange extends Located {
  prop: string;
  action: 'enter' | 'exit';
  reason: string;
}

export interface Shot extends Located {
  id: string;
  duration: number;
  framing: string;
  cameraAngle?: string;
  cutReason?: string;
  scene: string;
  location?: string;
  storyTime?: TimeRange;
  characters: CharacterInShot[];
  props: string[];
  propChanges: PropChange[];
  action: string;
  dialogue?: string;
  prompt?: string;
}

export interface Episode extends NamedEntity {
  number: number;
  characters: string[];
  locations: string[];
  props: string[];
  timeline?: EpisodeTimeline;
  targetDuration?: number;
  script?: TextDocument;
  shots: Shot[];
}

export interface Project {
  root: string;
  config: ProjectConfig;
  characters: ReadonlyMap<string, Character>;
  locations: ReadonlyMap<string, Location>;
  props: ReadonlyMap<string, Prop>;
  glossary: Term[];
  bible: TextDocument[];
  episodes: Episode[];
  style?: TextDocument;
}

export interface ProjectStats {
  episodes: number;
  characters: number;
  locations: number;
  props: number;
  shots: number;
  durationSeconds: number;
}

export interface RuleMetadata {
  code: string;
  description: string;
  severity: Severity;
  suggestion: string;
}

export interface Rule extends RuleMetadata {
  check(project: Project, report: (source: Source, message: string) => void): void;
}

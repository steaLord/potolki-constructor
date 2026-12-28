export type RoomShape = 'rect' | 'l';

export interface Room {
  shape: RoomShape;
  /** Длина комнаты по горизонтали, м */
  length: number;
  /** Ширина комнаты по вертикали, м */
  width: number;
  /** Размер выреза Г-образной комнаты по горизонтали, м */
  cutLength: number;
  /** Размер выреза Г-образной комнаты по вертикали, м */
  cutWidth: number;
}

export type CeilingType = 'single' | 'two-level' | 'niche' | 'light-line';
export type FabricType = 'matte' | 'glossy' | 'satin';
export type FixtureType = 'spot' | 'chandelier';
export type ContactMethod = 'whatsapp' | 'telegram' | 'call';
export type LightTool = 'spot' | 'chandelier' | 'cornice';

export interface Fixture {
  id: string;
  type: FixtureType;
  x: number;
  y: number;
}

export interface Cornice {
  id: string;
  wall: number;
  start: number;
  end: number;
}

export interface Contact {
  name: string;
  phone: string;
  method: ContactMethod;
  consent: boolean;
}

export interface Draft {
  step: number;
  room: Room;
  ceiling: CeilingType;
  fabric: FabricType;
  fixtures: Fixture[];
  cornices: Cornice[];
  contact: Contact;
  /** Снимок 3D-вида (jpeg data URL), делается перед переходом к заявке. */
  snapshot: string | null;
}

export interface Lead {
  id: string;
  createdAt: number;
  name: string;
  phone: string;
  method: ContactMethod;
  room: Room;
  ceiling: CeilingType;
  fabric: FabricType;
  fixtures: Fixture[];
  cornices: Cornice[];
  message: string;
  image: string | null;
  /** Удалось ли сохранить заявку в браузере (для честного текста на экране). */
  saved?: 'ok' | 'no-image' | 'failed';
}

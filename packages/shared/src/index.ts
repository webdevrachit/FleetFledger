export const componentNames = [
  'Battery', 'Keyboard', 'Display', 'Motherboard', 'RAM', 'SSD', 'Hard disk',
  'Charger', 'Hinges', 'Cooling fan', 'Touchpad', 'Ports', 'Webcam', 'Speakers',
];
export const cleaningTasks = [
  'External body cleaning', 'Screen cleaning', 'Keyboard cleaning', 'Port cleaning',
  'Internal dust removal', 'Fan and ventilation cleaning', 'Physical damage inspection',
  'Final condition inspection',
];
export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'ENGINEER';
export type ServiceStatus = 'DRAFT' | 'COMPLETED' | 'NEEDS_FOLLOW_UP';
export type ComponentAction = 'MISSING' | 'FAULTY' | 'REPAIRED' | 'REPLACED';
export type PhotoPhase = 'BEFORE' | 'AFTER';
export type Named = { id: string; name: string };
export type Person = Named & { email: string; role: Role; active: boolean };
export type Assignment = { user: Person; canRegister: boolean };
export type Session = { token: string; user: Person };
export type Project = Named & { client: Named; description: string; active: boolean; assignments: Assignment[] };
export type ServiceType = Named & { workflow: 'REPAIR' | 'CLEAN'; minPhotos: number; maxPhotos: number; checklist: string[] };
export type Photo = { id: string; phase: PhotoPhase; label: string; createdAt: string };
export type Component = { name: string; action: ComponentAction; details: string };
export type Service = {
  id: string; assetId: string; asset?: Asset; project: Named; engineer: Named; type: ServiceType;
  status: ServiceStatus; createdAt: string; submittedAt: string | null; arrivalDate: string;
  before: string; after: string; remarks: string; photos: Photo[]; components: Component[];
  repair: { problem: string; diagnosis: string; actions: string; tests: string } | null;
  cleaning: { checklist: { label: string; completed: boolean }[]; observations: string } | null;
};
export type Asset = {
  id: string; serial: string; tag: string; brand: string; model: string; processor: string;
  ram: string; storage: string; project: Project; condition: string; remarks: string;
  createdAt: string; lastArrival: string | null; lastService: string | null;
  status: 'REGISTERED' | ServiceStatus; engineer: Named | null;
};
export type Page<T> = { items: T[]; total: number; page: number; limit: number };
export const displayStatus = (status: string) => ({
  REGISTERED: 'Registered', DRAFT: 'In progress', COMPLETED: 'Completed',
  NEEDS_FOLLOW_UP: 'Needs follow-up',
}[status] ?? status);

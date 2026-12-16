// Imported templates remain small and untrusted. Their validated, expanded
// project representation can be substantially larger (rules have IDs/targets).
export const MAX_TEMPLATE_BYTES = 2 * 1024 * 1024;
export const MAX_PROJECT_BYTES = 8 * 1024 * 1024;

const svg = (cls: string, box: string, body: string) => `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${body}</svg>`;
/** Small line drawings, coloured by the text around them. */
export const icon = {
  car: svg('ico', '0 0 28 20', '<path d="M3 12l2.6-6.2A3 3 0 0 1 8.4 4h9.300a3 3 0 0 1 2.300 1.100L23.500 9.400l1.700.6A2 2 0 0 1 26.500 12v3h-2.300M18 15h-8M4 15H2v-3"/><circle cx="7" cy="15" r="2.700"/><circle cx="21" cy="15" r="2.700"/>'),
  motorbike: svg('ico', '0 0 28 20', '<circle cx="5.500" cy="14" r="3.800"/><circle cx="22.500" cy="14" r="3.800"/><path d="M5.500 14l4-5.500h7l2.500 5.500h-6L9.500 8.500M22.500 14L18.500 4H15M8 7.500h4"/>'),
  warn: svg('tri', '0 0 16 16', '<path d="M8 1.800l6.700 12H1.300z"/><path d="M8 6.200v3.600M8 11.700v.2"/>'),
  back: svg('', '0 0 20 20', '<path d="M12.500 4l-6 6 6 6"/>'),
  again: svg('', '0 0 20 20', '<path d="M4 10a6 6 0 1 0 2-4.500M6 2v4h4"/>'),
};

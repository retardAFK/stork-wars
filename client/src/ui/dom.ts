export const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;

import catalog from './catalog.mjs';
import {createKit} from './core.mjs';
export const {pools,allocatePortraits,renderPortrait}=createKit(catalog,import.meta.url);

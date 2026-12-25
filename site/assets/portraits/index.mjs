import catalog from './catalog.mjs?v=20261225-analytics';
import {createKit} from './core.mjs?v=20261225-analytics';
export const {pools,allocatePortraits,renderPortrait}=createKit(catalog,import.meta.url);

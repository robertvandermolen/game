import catalog from './catalog.mjs?v=20261224-portraits';
import {createKit} from './core.mjs?v=20261224-portraits';
export const {pools,allocatePortraits,renderPortrait}=createKit(catalog,import.meta.url);

// Stands in for norigin-spatial-navigation in the browser build (vite.config.ts): a browser has its own focus.
import { createContext } from 'preact';
import { useRef } from 'preact/hooks';

const nothing = () => {};
export const init = nothing;
export const setFocus = nothing;
export const getCurrentFocusKey = () => '';
export const doesFocusableExist = () => false;
export const GetBoundingClientRectAdapter = null;
export const FocusContext = createContext('');
export const SpatialNavigation = new Proxy({}, { get: () => nothing });
export const useFocusable = ({ focusKey = '' } = {}) => ({ ref: useRef(null), focusKey, focusSelf: nothing, focused: false, hasFocusedChild: false });

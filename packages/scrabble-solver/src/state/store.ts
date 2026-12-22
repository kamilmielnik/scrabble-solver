import { configureStore } from '@reduxjs/toolkit';
import reduxSaga from 'redux-saga';

import { appSlice } from './app';
import { boardSlice } from './board';
import { boardImageSlice } from './boardImage';
import { cellFiltersSlice } from './cellFilters';
import { dictionarySlice } from './dictionary';
import { hoveredTileSlice } from './hoveredTile';
import { hoveredWordSlice } from './hoveredWord';
import { i18nSlice } from './i18n';
import { rackSlice } from './rack';
import { resultsSlice } from './results';
import { rootSaga } from './sagas';
import { settingsSlice } from './settings';
import { solveSlice } from './solve';
import { verifySlice } from './verify';

const sagaMiddleware = reduxSaga();

export const store = configureStore({
  reducer: {
    app: appSlice.reducer,
    board: boardSlice.reducer,
    boardImage: boardImageSlice.reducer,
    cellFilters: cellFiltersSlice.reducer,
    dictionary: dictionarySlice.reducer,
    hoveredTile: hoveredTileSlice.reducer,
    hoveredWord: hoveredWordSlice.reducer,
    i18n: i18nSlice.reducer,
    rack: rackSlice.reducer,
    results: resultsSlice.reducer,
    settings: settingsSlice.reducer,
    solve: solveSlice.reducer,
    verify: verifySlice.reducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware({ serializableCheck: false }).concat([sagaMiddleware]),
});

sagaMiddleware.run(rootSaga);

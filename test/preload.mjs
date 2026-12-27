import { boundary, mockMarkets } from "./markets.mjs";

Date.now = () => boundary;
mockMarkets({ faults: process.env.MOCK_FAILURES === "1" });

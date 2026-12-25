#pragma once
struct TwoWire { void setSDA(int) {} void setSCL(int) {} void begin() {} void end() {} void setClock(unsigned long) {} };
static TwoWire Wire;

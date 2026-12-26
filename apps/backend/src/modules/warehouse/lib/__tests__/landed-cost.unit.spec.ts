import {
  allocate,
  allocateByQuantity,
  allocateByValue,
  allocateByWeight,
  roundCents,
  weightedAverageLandedCost,
} from "../landed-cost"

const sum = (rows: { allocatedFees: number }[]) =>
  rows.reduce((total, row) => total + row.allocatedFees, 0)

describe("landed cost (parity with the legacy warehouse formulas)", () => {
  it("spreads fees by share of FOB value", () => {
    const rows = allocateByValue(
      [{ fobValue: 6000 }, { fobValue: 3000 }, { fobValue: 1000 }],
      2500
    )
    expect(rows.map((r) => roundCents(r.allocatedFees))).toEqual([
      1500, 750, 250,
    ])
    expect(rows.map((r) => r.percentage)).toEqual([60, 30, 10])
    expect(sum(rows)).toBeCloseTo(2500, 6)
  })

  it("splits fees evenly when no item has a value", () => {
    const rows = allocateByValue([{ fobValue: 0 }, { fobValue: 0 }], 100)
    expect(rows.map((r) => r.allocatedFees)).toEqual([50, 50])
  })

  it("spreads fees by share of units", () => {
    const rows = allocateByQuantity([{ quantity: 30 }, { quantity: 10 }], 400)
    expect(rows.map((r) => r.allocatedFees)).toEqual([300, 100])
    expect(allocateByQuantity([{ quantity: 0 }], 400)[0].allocatedFees).toBe(0)
  })

  it("spreads fees by share of weight and ignores missing weights", () => {
    const rows = allocateByWeight(
      [{ weight: 150 }, { weight: 50 }, { weight: null }],
      800
    )
    expect(rows.map((r) => r.allocatedFees)).toEqual([600, 200, 0])
    // No weights at all falls back to an even split
    const even = allocateByWeight([{ weight: null }, { weight: 0 }], 90)
    expect(even.map((r) => r.allocatedFees)).toEqual([45, 45])
  })

  it("picks the method and defaults to value", () => {
    const items = [
      { fobValue: 900, quantity: 1, weight: 10 },
      { fobValue: 100, quantity: 9, weight: 90 },
    ]
    expect(allocate("VALUE", items, 100).map((r) => r.allocatedFees)).toEqual([
      90, 10,
    ])
    expect(
      allocate("QUANTITY", items, 100).map((r) => r.allocatedFees)
    ).toEqual([10, 90])
    expect(allocate("WEIGHT", items, 100).map((r) => r.allocatedFees)).toEqual([
      10, 90,
    ])
  })

  it("gives the unit landed cost: unit FOB plus fees per unit", () => {
    // 20 bumpers at $300 FOB and 100 filters at $5 FOB share $1,300 of fees
    const items = [
      { fobValue: 6000, quantity: 20, weight: null },
      { fobValue: 500, quantity: 100, weight: null },
    ]
    const [bumper, filter] = allocate("VALUE", items, 1300)
    expect(roundCents(300 + bumper.allocatedFees / 20)).toBe(360)
    expect(roundCents(5 + filter.allocatedFees / 100)).toBe(6)
  })

  it("averages landed cost across shipments by received quantity", () => {
    expect(
      weightedAverageLandedCost([
        { unitLandedCost: 360, receivedQty: 20, orderedQty: 20 },
        { unitLandedCost: 400, receivedQty: 10, orderedQty: 10 },
      ])
    ).toBe(373.33)
  })

  it("uses ordered quantity until a line is received and skips empty lines", () => {
    expect(
      weightedAverageLandedCost([
        { unitLandedCost: 100, receivedQty: 0, orderedQty: 10 },
        { unitLandedCost: 200, receivedQty: 30, orderedQty: 50 },
        { unitLandedCost: 0, receivedQty: 99, orderedQty: 99 },
        { unitLandedCost: 500, receivedQty: 0, orderedQty: 0 },
      ])
    ).toBe(175)
    expect(weightedAverageLandedCost([])).toBeNull()
  })
})

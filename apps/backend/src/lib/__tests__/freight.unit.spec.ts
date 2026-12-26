import { deliveryKind, deliveryRuleViolation } from "../freight"

describe("freight delivery rules", () => {
  it("classifies delivery options by type code, then by name", () => {
    expect(deliveryKind({ type_code: "freight", name: "Anything" })).toBe(
      "freight"
    )
    expect(deliveryKind({ name: "Freight (we call with a quote)" })).toBe(
      "freight"
    )
    expect(deliveryKind({ type_code: "pickup" })).toBe("pickup")
    expect(deliveryKind({ name: "Local Pickup (Detroit, MI)" })).toBe("pickup")
    expect(deliveryKind({ type_code: "ground", name: "Standard Ground" })).toBe(
      "ground"
    )
    expect(deliveryKind({ name: "Courier" })).toBe("other")
  })

  it("blocks parcel shipping for oversized parts", () => {
    expect(deliveryRuleViolation("ground", ["VN-BUMPER-01"])).toMatch(
      /VN-BUMPER-01 is an oversized part/
    )
    expect(deliveryRuleViolation("other", ["A", "B"])).toMatch(
      /A, B are oversized parts/
    )
  })

  it("allows freight or pickup for oversized parts", () => {
    expect(deliveryRuleViolation("freight", ["VN-BUMPER-01"])).toBeNull()
    expect(deliveryRuleViolation("pickup", ["VN-BUMPER-01"])).toBeNull()
  })

  it("keeps freight for carts that need it", () => {
    expect(deliveryRuleViolation("freight", [])).toMatch(/only for oversized/)
    expect(deliveryRuleViolation("ground", [])).toBeNull()
    expect(deliveryRuleViolation("pickup", [])).toBeNull()
  })
})

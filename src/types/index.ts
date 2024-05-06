// these cannot repeat within a single meal:
// a beef and a chicken dish for dinner is OK
// but a beef and a beef dish for dinner is NOT
export type NonRepeatableWithinMeals =
  | "BEEF"
  | "CHICKEN"
  | "PORK"
  | "SHRIMP"
  | "SILKIE";

// these cannot repeat between days
export type NonRepeatableBetweenDays = "NR1" | "NR2" | "NR3" | "NR4" | "NR5";

export enum MealEnum {
  BREAKFAST = "BREAKFAST",
  LUNCH = "LUNCH",
  DINNER = "DINNER",
  SNACK = "SNACK",
  DRINK = "DRINK",
}
// this is equivalent to
// type Meal = "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK" | "DRINK";
export type Meal = keyof typeof MealEnum;

export type Recipe = {
  id: string;
  title: string;
  nonRepeatableWithinMeals: Array<NonRepeatableWithinMeals>;
  nonRepeatableBetweenDays: Array<NonRepeatableBetweenDays>;
  meal: Array<Meal>;
};

export type DietDay = {
  totalRecipes: number;
  meals: Record<
    Meal,
    {
      totalRecipes: number;
      recipeIds: Array<string>;
    }
  >;
};

export type Diet = {
  id: string;
  title: string;
  duration: number;
  dietDays: Array<DietDay>;
};

export type DaysOfTheWeek =
  | "SUNDAY"
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY";

export type DietSchedule = Record<DaysOfTheWeek, boolean>;

export type HistoryNode = {
  id: string;
  personId: string;
  previousHistoryNodeId: string | null;
  date: string;
  dietDay: DietDay | null;
};

export type Subscription = {
  customerId: string;
  startDate: string;
  endDate: string;
  dietId: string;
}

export type SubscriptionDTO = {
  customerName: string;
  startDate: string;
  endDate: string;
  diet: {
    title: string;
    dietDays: Array<DietDay>;
  };
  customerRestrictions: Array<DietaryRestriction>;
}

export type Person = {
  id: string;
  name: string;
  restrictions: Array<DietaryRestriction>;
};

export enum DietaryRestrictionEnum {
  NO_MEAT = "NO_MEAT",
  NO_PORK = "NO_PORK",
  NO_LACTOSE = "NO_LACTOSE"
}
export type DietaryRestriction = keyof typeof DietaryRestrictionEnum;

export type DietaryRestrictionsForPerson = {
  personId: string;
  dietaryRestrictions: Array<DietaryRestriction>;
}

export type CombinationsAlgorithmInput = {
  intersectingDates: Array<string>;
  dietDaysByDate: Record<string, DietDay>;
  recipeIdsByMealByDate: Record<string, Record<Meal, Array<string>>>;
}

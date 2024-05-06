import { Body, Post, Route } from "tsoa";
import { getSubscriptions } from "../repositories/subscriptions.repository";
import {
  Meal,
  CombinationsAlgorithmInput,
  SubscriptionDTO
} from "../types";
import { getRecipeIdsByMeal } from "../repositories/recipes.repository";
import { getCombinationsAlgorithmInputs } from '../services/subscriptions.service';

type PlanResponse = {
  message: string;
}

export type CreatePlanPropsType = {
  from: string;
  to: string;
}

@Route("plan")
export default class PlanController {
  @Post("/")
  public async createPlan(
    @Body() props:CreatePlanPropsType
  ): Promise<PlanResponse> {
    console.log("PlanController props", props);

    const subscriptions:Array<SubscriptionDTO> = await getSubscriptions({date: props.from});
    const recipeIdsByMeal:Record<Meal, Array<string>> = await getRecipeIdsByMeal();
    
    const combinationsAlgorithmInputs:Array<CombinationsAlgorithmInput> = await Promise.all(subscriptions.map((subscription:SubscriptionDTO) => {
      const combinationsAlgorithmInput = getCombinationsAlgorithmInputs({
        from: props.from,
        to: props.to,
        recipeIdsByMeal,
        subscription
      });
      return combinationsAlgorithmInput;
    }));
    console.log("combinationsAlgorithmInputs", combinationsAlgorithmInputs);
      
    return {
      message: "OK"
    };
  }
}

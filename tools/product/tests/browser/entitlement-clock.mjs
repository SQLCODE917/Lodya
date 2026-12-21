// Keep the production process on the editable week of the reservation across both starts.
import { mock } from "node:test";
mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-06T12:00:00Z") });

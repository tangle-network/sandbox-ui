---
"@tangle-network/sandbox-ui": minor
---

`WorkflowTable`, from `@tangle-network/sandbox-ui/workflows`, lists workflows one to a line: what each does, what starts it, a bar for each of its latest runs, and what it needs from a person with the buttons that settle it. The ones that need somebody come first. It takes the platform's own list rows, makes no requests, and stacks on a phone. `WorkflowRunBars` draws the bars alone, `WorkflowNeedLine` says what one workflow needs, and `WorkflowRunList` lists its runs. `explainWorkflowError`, `describeWorkflowStart` and `describeWorkflowRun` say a failure code, a trigger and a run in plain words. A schedule on a range of days or at several hours is now said in words too, here and on the graph.

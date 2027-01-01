// Fixed copy for the local writing walkthrough. No prompt leaves the page.
export const rewrites = [
  {
    name: "Client email",
    before:
      "I just wanted to reach out to see if you might be able to send the final draft by Friday.",
    after: "Could you send the final draft by Friday?",
  },
  {
    name: "Cover letter",
    before:
      "I was responsible for leading a team of six designers who worked on the new checkout.",
    after: "I led six designers through a checkout redesign.",
  },
  {
    name: "Project update",
    before:
      "Due to the fact that testing finished early, we are now in a position to launch on Tuesday.",
    after: "Testing finished early, so we can launch on Tuesday.",
  },
  {
    name: "Invitation",
    before:
      "We would like to extend an invitation to you to join us for the opening of our studio on Saturday.",
    after: "Join us on Saturday for our studio opening.",
  },
];

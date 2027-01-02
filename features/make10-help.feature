@browser
Feature: Make 10 shows the right stack after a second miss
  A first miss leaves the child to think. After a second miss the empty spaces are
  counted, and when the voice has counted them the right stack glows. It hides while a stack is
  in hand, and ends only when a stack is dropped in the rocket.

  Scenario: Taking away, what has to go is counted and then the right crate glows
    Given "Comet", age 5, plays on the tablet
    And "Comet" has got as far as Take away on the tablet
    When "Comet" starts Take away on the tablet
    And "Comet" drags a wrong stack on the tablet
    Then no stack glows on the tablet
    And the tank on the tablet is full again
    When "Comet" drags a wrong stack on the tablet
    Then the tablet counted what has to go
    And the right stack comes to glow on the tablet
    When "Comet" drags the right stack once on the tablet
    Then the tablet has counted one launch, and one more attempt

  Scenario: The right stack glows after the counting, and a launch after it is not a first try
    Given "Comet", age 5, plays on the tablet
    When "Comet" starts Make 10 on the tablet
    And the rocket on the tablet has one empty space
    And "Comet" drags a wrong stack on the tablet
    Then no stack glows on the tablet
    Given the voice on the tablet takes 2 seconds to count
    When "Comet" drags a wrong stack on the tablet
    Then no stack glows on the tablet
    And the right stack comes to glow on the tablet
    And it glowed on the tablet only after the voice had counted
    And no stack on the tablet glowed while the child had to wait
    When "Comet" picks up a wrong stack on the tablet
    Then no stack glows on the tablet
    And the stack in hand on the tablet has its usual size
    When "Comet" lets it go short of the rocket on the tablet
    Then the right stack glows on the tablet
    When "Comet" taps a stack on the tablet
    Then the right stack glows on the tablet
    When "Comet" picks up a wrong stack on the tablet
    And "Comet" takes it to the rocket on the tablet
    Then the right stack glows on the tablet
    When "Comet" drags the right stack once on the tablet
    Then the tablet has counted one launch, and one more attempt
    And only the first drag on the tablet moved the skill rating
    And no stack glows on the tablet
    When "Comet" drags a wrong stack on the tablet
    And "Comet" drags a wrong stack on the tablet
    And "Comet" taps a stack on the tablet
    Then no stack glows on the tablet
    And the right stack comes to glow on the tablet
    And it glowed on the tablet only after the voice had counted

  Scenario: A third wrong stack during the count leaves no half of it on the rocket
    Given "Comet", age 5, plays on the tablet
    When "Comet" starts Make 10 on the tablet
    And the rocket on the tablet has four empty spaces
    And "Comet" drags a wrong stack on the tablet
    Given the voice on the tablet never says it has finished
    When "Comet" drags a wrong stack on the tablet
    And "Comet" drags a wrong stack on the tablet
    Then no number of a count stands on the rocket on the tablet

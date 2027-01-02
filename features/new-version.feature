@browser
Feature: A new version never interrupts a child
  The game updates itself. What is open stays as it is, and a parent can read which
  version that is and whether a newer one is ready.

  Scenario: A new version comes out while the game is open
    Given "Comet", age 5, plays on the tablet
    And "Orbit", age 13, plays on the laptop
    And "Comet" starts Make 10 on the tablet
    And a parent has the parent page open on the laptop
    When a new version comes out, and both devices download it
    Then "Comet" is still in the same round on the tablet
    And the parent page open on the laptop shows the old version, and says that a new one is ready
    When the game is closed and opened again on the laptop
    Then the parent page on the laptop shows the new version, and says nothing more
